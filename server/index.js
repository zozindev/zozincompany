import express from "express";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CodexAdapter } from "./codex-adapter.js";
import { assetsDir, ensureDataDirs, listRuns, readRun, rootDir, runWorkspace, saveRun } from "./store.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 4317);
const clients = new Map();
const controllers = new Map();
const runQueues = new Map();
const activeRuns = new Map();
const allowedRuntimeAgents = new Set(["pm", "developer", "reviewer"]);

app.use(express.json({ limit: "1mb" }));

function now() {
  return new Date().toISOString();
}

function runId() {
  return `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

async function loadAgents() {
  const raw = await readFile(path.join(rootDir, "config", "agents.json"), "utf8");
  return JSON.parse(raw);
}

function sendEvent(runIdValue, event) {
  const payload = `data: ${JSON.stringify(event)}\n\n`;
  for (const res of clients.get(runIdValue) || []) {
    res.write(payload);
  }
}

async function patchRun(runIdValue, mutator) {
  const previous = runQueues.get(runIdValue) || Promise.resolve();
  const operation = previous.catch(() => {}).then(async () => {
    const run = activeRuns.get(runIdValue) || (await readRun(runIdValue));
    mutator(run);
    run.updatedAt = now();
    activeRuns.set(runIdValue, run);
    await saveRun(run);
    sendEvent(runIdValue, { type: "run", run });
    return run;
  });
  const tail = operation.catch(() => {});
  runQueues.set(runIdValue, tail);
  tail.finally(() => {
    if (runQueues.get(runIdValue) === tail) {
      runQueues.delete(runIdValue);
    }
  });
  return operation;
}

function appendMessage(run, agentId, type, content, meta = {}) {
  run.messages.push({
    agentId,
    type,
    content,
    meta: {
      round: run.round || 1,
      ...meta
    },
    timestamp: now()
  });
}

function currentRound(run) {
  const roundNumber = run.round || 1;
  run.rounds = Array.isArray(run.rounds) ? run.rounds : [];
  let round = run.rounds.find((item) => item.round === roundNumber);
  if (!round) {
    round = {
      round: roundNumber,
      type: roundNumber === 1 ? "initial" : "follow-up",
      request: run.currentRequest || run.request,
      targetAgentIds: run.targetAgentIds || ["team"],
      status: run.status || "created",
      startedAt: now(),
      completedAt: null,
      agentOutputs: [],
      changedFiles: [],
      finalResult: ""
    };
    run.rounds.push(round);
  }
  return round;
}

function updateCurrentRound(run, updates) {
  Object.assign(currentRound(run), updates);
}

async function workspaceSnapshot(workspacePath) {
  const files = new Map();

  async function walk(dir) {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      const relativePath = path.relative(workspacePath, fullPath).replaceAll(path.sep, "/");
      if (relativePath.startsWith(".git/") || relativePath === ".git") continue;
      if (entry.name.startsWith(".zozincompany-")) continue;
      if (entry.isDirectory()) {
        await walk(fullPath);
        continue;
      }
      if (!entry.isFile()) continue;
      const info = await stat(fullPath);
      files.set(relativePath, {
        path: relativePath,
        size: info.size,
        mtimeMs: Math.round(info.mtimeMs)
      });
    }
  }

  await walk(workspacePath);
  return files;
}

function diffSnapshots(before, after) {
  const changed = [];
  for (const [filePath, next] of after.entries()) {
    const prev = before.get(filePath);
    if (!prev) {
      changed.push({ ...next, status: "added" });
    } else if (prev.size !== next.size || prev.mtimeMs !== next.mtimeMs) {
      changed.push({ ...next, status: "modified" });
    }
  }
  for (const [filePath, prev] of before.entries()) {
    if (!after.has(filePath)) {
      changed.push({ ...prev, status: "deleted" });
    }
  }
  return changed.sort((a, b) => a.path.localeCompare(b.path));
}

function addUsage(run, agentId, usage) {
  if (!usage?.totalTokens) return;
  run.usage = run.usage || { totalTokens: 0, turns: [] };
  run.usage.totalTokens += usage.totalTokens;
  run.usage.turns.push({
    agentId,
    totalTokens: usage.totalTokens,
    timestamp: now()
  });
}

function selectedAgentSet(value) {
  if (!Array.isArray(value) || value.length === 0 || value.includes("team")) return null;
  const selected = value.filter((id) => allowedRuntimeAgents.has(id));
  return selected.length > 0 ? new Set(selected) : null;
}

function runnableAgentsFrom(configuredAgents, targetAgentIds) {
  const selected = selectedAgentSet(targetAgentIds);
  return configuredAgents
    .filter((agent) => allowedRuntimeAgents.has(agent.id))
    .filter((agent) => !selected || selected.has(agent.id))
    .map((agent) => ({
      ...agent,
      enabled: agent.enabled !== false,
      runtimeEnabled: true,
      status: "queued"
    }));
}

function agentPrompt(agent, run, previousOutput) {
  const requestHistory = (run.requests || [{ type: "initial", content: run.request }])
    .map((item, index) => `${index + 1}. [${item.type}] ${item.content}`)
    .join("\n");
  const currentRequest = run.currentRequest || run.request;

  const base = [
    `You are ${agent.name} in zozincompany.`,
    `Role instruction: ${agent.prompt}`,
    "Use Korean unless the requested artifact requires another language.",
    "Do not use OpenAI API keys or the OpenAI Agents SDK.",
    `Project title: ${run.projectTitle}`,
    `Current user request:\n${currentRequest}`,
    `Request history:\n${requestHistory}`,
    `Workspace path: ${run.workspacePath}`,
    `Previous final result:\n${run.previousFinalResult || "(none)"}`
  ];

  if (agent.id === "pm") {
    base.push("Create a concise implementation brief and concrete next-step instructions for the Developer.");
  }
  if (agent.id === "developer") {
    base.push(`PM output:\n${previousOutput || "(no PM output)"}`);
    base.push("Implement only the requested artifact or files in the workspace. Summarize changed files.");
  }
  if (agent.id === "reviewer") {
    base.push(`Developer output:\n${previousOutput || "(no Developer output)"}`);
    base.push("Review the workspace result. Report bugs, missing pieces, security concerns, and verification gaps.");
  }
  if (run.targetAgentIds?.length === 1) {
    base.push(`This turn is directed only to ${agent.name}. Do not assume the full team will run after you.`);
  }

  return base.join("\n\n");
}

async function executeRun(runIdValue) {
  const controller = new AbortController();
  controllers.set(runIdValue, controller);

  const emit = async (agentId, content, meta = {}) => {
    await patchRun(runIdValue, (run) => {
      appendMessage(run, agentId, "log", content, meta);
    });
  };

  const adapter = new CodexAdapter({ emit });
  let previousOutput = "";
  let beforeSnapshot = new Map();

  try {
    await patchRun(runIdValue, (run) => {
      run.status = "planning";
      updateCurrentRound(run, {
        status: "running",
        startedAt: now(),
        completedAt: null,
        finalResult: "",
        changedFiles: [],
        agentOutputs: []
      });
      appendMessage(run, "system", "log", "실행을 시작합니다.");
    });

    const probe = await adapter.startThread();
    await patchRun(runIdValue, (run) => {
      run.codex = probe;
    });

    const run = activeRuns.get(runIdValue) || (await readRun(runIdValue));
    beforeSnapshot = await workspaceSnapshot(run.workspacePath);
    for (const agent of run.agents.filter((item) => item.enabled && item.runtimeEnabled)) {
      if (controller.signal.aborted) throw new Error("Run stopped by user.");

      await patchRun(runIdValue, (current) => {
        current.status =
          agent.id === "pm" ? "planning" : agent.id === "developer" ? "building" : "reviewing";
        updateCurrentRound(current, { status: current.status });
        current.agents = current.agents.map((item) =>
          item.id === agent.id ? { ...item, status: "running" } : item
        );
      });

      const turn = await adapter.runTurn(agent, agentPrompt(agent, run, previousOutput), run.workspacePath, controller.signal);
      previousOutput = turn.content;

      await patchRun(runIdValue, (current) => {
        current.agents = current.agents.map((item) =>
          item.id === agent.id ? { ...item, status: "done" } : item
        );
        addUsage(current, agent.id, turn.usage);
        currentRound(current).agentOutputs.push({
          agentId: agent.id,
          agentName: agent.name,
          content: turn.content || `${agent.name} 완료`,
          usage: turn.usage,
          timestamp: now()
        });
        appendMessage(current, agent.id, "message", turn.content || `${agent.name} 완료`, {
          usage: turn.usage
        });
      });
    }

    const finalRun = activeRuns.get(runIdValue) || (await readRun(runIdValue));
    const afterSnapshot = await workspaceSnapshot(finalRun.workspacePath);
    const changedFiles = diffSnapshots(beforeSnapshot, afterSnapshot);

    await patchRun(runIdValue, (run) => {
      run.status = "completed";
      run.finalResult = previousOutput || "실행이 완료되었습니다.";
      run.artifacts = [{ type: "directory", path: run.workspacePath }, ...changedFiles.map((file) => ({ type: "file", ...file }))];
      updateCurrentRound(run, {
        status: "completed",
        completedAt: now(),
        changedFiles,
        finalResult: run.finalResult
      });
      appendMessage(run, "system", "log", "실행이 완료되었습니다.");
    });
  } catch (error) {
    const stopped = controller.signal.aborted;
    await patchRun(runIdValue, (run) => {
      run.status = stopped ? "stopped" : "failed";
      updateCurrentRound(run, {
        status: run.status,
        completedAt: now()
      });
      run.agents = run.agents.map((agent) =>
        agent.status === "running" ? { ...agent, status: stopped ? "stopped" : "failed" } : agent
      );
      appendMessage(run, "system", "log", stopped ? "사용자가 실행을 중지했습니다." : error.message);
    });
  } finally {
    controllers.delete(runIdValue);
  }
}

app.get("/api/health", async (_req, res) => {
  const adapter = new CodexAdapter({ emit: () => {} });
  res.json({
    ok: true,
    host,
    port,
    codex: await adapter.probe()
  });
});

app.get("/api/agents", async (_req, res) => {
  const agents = await loadAgents();
  res.json(agents);
});

app.get("/api/runs", async (_req, res) => {
  const persisted = await listRuns();
  const merged = new Map(persisted.map((run) => [run.runId, run]));
  for (const run of activeRuns.values()) {
    merged.set(run.runId, run);
  }
  res.json(
    Array.from(merged.values()).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  );
});

app.get("/api/runs/:runId", async (req, res) => {
  res.json(activeRuns.get(req.params.runId) || (await readRun(req.params.runId)));
});

app.get("/api/runs/:runId/events", async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const set = clients.get(req.params.runId) || new Set();
  set.add(res);
  clients.set(req.params.runId, set);
  res.write(`data: ${JSON.stringify({ type: "connected" })}\n\n`);

  req.on("close", () => {
    set.delete(res);
  });
});

app.post("/api/runs", async (req, res) => {
  await ensureDataDirs();
  const projectTitle = String(req.body.projectTitle || "Untitled project").slice(0, 120);
  const request = String(req.body.request || "").trim();

  if (!request) {
    res.status(400).json({ error: "request is required" });
    return;
  }

  const configuredAgents = Array.isArray(req.body.agents) ? req.body.agents : await loadAgents();
  const targetAgentIds = Array.isArray(req.body.targetAgentIds) ? req.body.targetAgentIds : ["team"];
  const runnableAgents = runnableAgentsFrom(configuredAgents, targetAgentIds);

  const id = runId();
  const workspacePath = runWorkspace(id);
  await mkdir(workspacePath, { recursive: true });
  await writeFile(
    path.join(workspacePath, "REQUEST.md"),
    `# ${projectTitle}\n\n${request}\n`,
    "utf8"
  );

  const run = {
    runId: id,
    projectTitle,
    request,
    currentRequest: request,
    requests: [{ type: "initial", content: request, timestamp: now() }],
    rounds: [
      {
        round: 1,
        type: "initial",
        request,
        targetAgentIds,
        status: "created",
        startedAt: now(),
        completedAt: null,
        agentOutputs: [],
        changedFiles: [],
        finalResult: ""
      }
    ],
    targetAgentIds,
    round: 1,
    status: "created",
    workspacePath,
    createdAt: now(),
    updatedAt: now(),
    agents: runnableAgents,
    messages: [],
    artifacts: [],
    finalResult: "",
    codex: null
  };

  await saveRun(run);
  activeRuns.set(id, run);
  res.status(201).json(run);
  executeRun(id);
});

app.post("/api/runs/:runId/continue", async (req, res) => {
  const request = String(req.body.request || "").trim();

  if (!request) {
    res.status(400).json({ error: "request is required" });
    return;
  }

  if (controllers.has(req.params.runId)) {
    res.status(409).json({ error: "run is already active" });
    return;
  }

  const configuredAgents = Array.isArray(req.body.agents) ? req.body.agents : null;
  const targetAgentIds = Array.isArray(req.body.targetAgentIds) ? req.body.targetAgentIds : ["team"];
  const nextRun = await patchRun(req.params.runId, (run) => {
    const agentsSource = configuredAgents || run.agents;
    run.previousFinalResult = run.finalResult || "";
    run.currentRequest = request;
    run.requests = [
      ...(run.requests || [{ type: "initial", content: run.request, timestamp: run.createdAt }]),
      { type: "follow-up", content: request, timestamp: now() }
    ];
    run.round = (run.round || 1) + 1;
    run.rounds = [
      ...(run.rounds || []),
      {
        round: run.round,
        type: "follow-up",
        request,
        targetAgentIds,
        status: "created",
        startedAt: now(),
        completedAt: null,
        agentOutputs: [],
        changedFiles: [],
        finalResult: ""
      }
    ];
    run.targetAgentIds = targetAgentIds;
    run.status = "created";
    run.finalResult = "";
    run.artifacts = [];
    run.agents = runnableAgentsFrom(agentsSource, targetAgentIds);
    appendMessage(run, "user", "message", request, { round: run.round, targetAgentIds });
  });

  res.json(nextRun);
  executeRun(req.params.runId);
});

app.post("/api/runs/:runId/stop", async (req, res) => {
  const controller = controllers.get(req.params.runId);
  if (controller) controller.abort();
  await patchRun(req.params.runId, (run) => {
    if (!["completed", "failed", "stopped"].includes(run.status)) run.status = "stopped";
  });
  res.json({ ok: true });
});

app.get("/api/usage", async (_req, res) => {
  const runs = await listRuns();
  const totalTokens = runs.reduce((sum, run) => sum + (run.usage?.totalTokens || 0), 0);
  res.json({
    scope: "local-app-observed",
    totalTokens,
    runs: runs.map((run) => ({
      runId: run.runId,
      projectTitle: run.projectTitle,
      totalTokens: run.usage?.totalTokens || 0,
      turns: run.usage?.turns || []
    }))
  });
});

const distDir = path.join(rootDir, "dist");
app.use("/user-assets", express.static(assetsDir, { fallthrough: false }));
app.use(express.static(distDir));
app.use((_req, res) => {
  res.sendFile(path.join(distDir, "index.html"));
});

await ensureDataDirs();
app.listen(port, host, () => {
  console.log(`zozincompany server listening on http://${host}:${port}`);
});
