import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { access, mkdtemp, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const CODEX_BIN = process.env.CODEX_BIN || "codex.cmd";

function codexInvocation(args) {
  if (process.platform === "win32" && (CODEX_BIN === "codex.cmd" || CODEX_BIN === "codex")) {
    const appData = process.env.APPDATA;
    const codexJs = appData
      ? path.join(appData, "npm", "node_modules", "@openai", "codex", "bin", "codex.js")
      : "";

    if (codexJs && existsSync(codexJs)) {
      return { command: process.execPath, args: [codexJs, ...args] };
    }
  }

  return { command: CODEX_BIN, args };
}

function redact(value) {
  return String(value)
    .replace(/Authorization:\s*Bearer\s+\S+/gi, "Authorization: Bearer [redacted]")
    .replace(/api[_-]?key\s*[:=]\s*\S+/gi, "api_key=[redacted]")
    .replace(/token\s*[:=]\s*\S+/gi, "token=[redacted]");
}

function visibleLog(value) {
  return redact(value)
    .split(/\r?\n/)
    .filter((line) => {
      const text = line.trim();
      if (!text) return false;
      if (text.includes("WARN codex_core_plugins::manifest")) return false;
      if (text.includes("WARN codex_core_skills::loader")) return false;
      if (text.includes("WARN codex_memories_write::")) return false;
      if (text.includes("WARN codex_core::shell_snapshot")) return false;
      if (text === "Reading additional input from stdin...") return false;
      return true;
    })
    .join("\n")
    .trim();
}

function parseTokenUsage(value) {
  const match = String(value).match(/tokens used\s+([\d,]+)/i);
  if (!match) return null;
  return {
    totalTokens: Number(match[1].replace(/,/g, ""))
  };
}

function runCommand(command, args, options = {}) {
  const timeoutMs = options.timeoutMs || 15000;

  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(command, args, {
        cwd: options.cwd,
        env: options.env || process.env,
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true
      });
    } catch (error) {
      resolve({ ok: false, code: null, stdout: "", stderr: error.message });
      return;
    }

    let stdout = "";
    let stderr = "";
    const dataWrites = [];
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
    }, timeoutMs);

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
      dataWrites.push(Promise.resolve(options.onData?.(chunk.toString(), "stdout")).catch(() => {}));
    });

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
      dataWrites.push(Promise.resolve(options.onData?.(chunk.toString(), "stderr")).catch(() => {}));
    });

    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ ok: false, code: null, stdout, stderr: error.message });
    });

    child.on("close", async (code) => {
      clearTimeout(timer);
      await Promise.all(dataWrites);
      resolve({ ok: code === 0, code, stdout: redact(stdout), stderr: redact(stderr) });
    });

    options.signal?.addEventListener("abort", () => {
      child.kill("SIGTERM");
    });
  });
}

export class CodexAdapter {
  constructor({ emit }) {
    this.emit = emit;
  }

  async probe() {
    const helpCommand = codexInvocation(["app-server", "--help"]);
    const help = await runCommand(helpCommand.command, helpCommand.args, { timeoutMs: 10000 });
    if (!help.ok) {
      return {
        available: false,
        mode: "cli-fallback",
        reason: "codex app-server help command failed",
        detail: help.stderr || help.stdout
      };
    }

    const schemaOutDir = await mkdtemp(path.join(os.tmpdir(), "zozincompany-schema-"));
    const schemaCommand = codexInvocation(["app-server", "generate-json-schema", "--out", schemaOutDir]);
    const schema = await runCommand(schemaCommand.command, schemaCommand.args, {
      timeoutMs: 10000
    });

    return {
      available: true,
      mode: "app-server-probed",
      reason: schema.ok
        ? "app-server command and protocol schema are available"
        : "app-server exists, but schema generation failed; CLI fallback will be used for turns",
      detail: schema.ok ? "schema generated" : schema.stderr || schema.stdout
    };
  }

  async startThread() {
    const probe = await this.probe();
    await this.emit("system", probe.available ? "app-server 탐지 완료" : "app-server 탐지 실패", probe);
    return probe;
  }

  async runTurn(agent, prompt, workspacePath, signal) {
    await access(workspacePath);

    await this.emit(agent.id, `${agent.name} 실행 준비`, {
      model: agent.model,
      reasoningEffort: agent.reasoningEffort
    });

    await this.emit(agent.id, "app-server 우선 연동을 시도했지만 MVP 턴 실행은 CLI fallback으로 처리합니다.", {
      reason: "현재 Codex app-server는 실험적 프로토콜이며, 이 MVP는 CodexAdapter 경계만 유지합니다."
    });

    const outputFile = path.join(workspacePath, `.zozincompany-${agent.id}-last-message.md`);
    const args = [
      "--ask-for-approval",
      "never",
      "--sandbox",
      "workspace-write",
      "--cd",
      workspacePath
    ];

    if (agent.model && agent.model !== "default") {
      args.push("--model", agent.model);
    }

    if (agent.reasoningEffort && agent.reasoningEffort !== "default") {
      args.push("-c", `model_reasoning_effort="${agent.reasoningEffort}"`);
    }

    args.push(
      "exec",
      "--skip-git-repo-check",
      "--color",
      "never",
      "--output-last-message",
      outputFile,
      prompt
    );

    const command = codexInvocation(args);
    const result = await runCommand(command.command, command.args, {
      cwd: workspacePath,
      signal,
      timeoutMs: 1000 * 60 * 20,
      onData: (chunk, stream) => {
        const line = visibleLog(chunk);
        if (line) return this.emit(agent.id, line, { stream });
        return undefined;
      }
    });

    if (!result.ok) {
      throw new Error(result.stderr || result.stdout || `${agent.name} failed with code ${result.code}`);
    }

    const usage = parseTokenUsage(`${result.stdout}\n${result.stderr}`);
    try {
      const finalMessage = await readFile(outputFile, "utf8");
      return {
        content: finalMessage.trim() || result.stdout.trim(),
        usage
      };
    } catch {
      return {
        content: result.stdout.trim(),
        usage
      };
    }
  }
}
