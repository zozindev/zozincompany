import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { randomBytes } from "node:crypto";
import { EventEmitter } from "node:events";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import type { CodexModel } from "../../shared/types.js";
import { discoverSensitivePaths } from "../permissions/discover.js";

interface RpcMessage {
  id?: number | string;
  method?: string;
  params?: Record<string, unknown>;
  result?: Record<string, unknown>;
  error?: { code?: number; message?: string };
}

interface PendingRequest {
  resolve: (value: Record<string, unknown>) => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
}

interface ActiveTurn {
  resolve: (value: string) => void;
  reject: (error: Error) => void;
  text: string;
}

export interface RunTurnInput {
  threadId?: string;
  employeeId: string;
  workItemId: string;
  prompt: string;
  cwd: string;
  writableRoot?: string;
  model?: string;
  effort?: string;
}

export interface RunTurnResult {
  threadId: string;
  turnId: string;
  content: string;
}

function codexCommand(): { command: string; args: string[] } {
  const nodeCommand = findNodeCommand();
  if (process.platform === "win32") {
    const appData = process.env.APPDATA;
    const codexJs = appData
      ? path.join(appData, "npm", "node_modules", "@openai", "codex", "bin", "codex.js")
      : "";
    if (codexJs && existsSync(codexJs)) return { command: nodeCommand, args: [codexJs] };
    return { command: "codex.cmd", args: [] };
  }
  return { command: "codex", args: [] };
}

function findNodeCommand(): string {
  if (!process.versions.electron) return process.execPath;
  const executable = process.platform === "win32" ? "node.exe" : "node";
  for (const entry of (process.env.PATH || "").split(path.delimiter)) {
    const candidate = path.join(entry, executable);
    if (existsSync(candidate)) return candidate;
  }
  return executable;
}

function permissionConfig(input: RunTurnInput, approvedSensitivePaths: string[]): Record<string, unknown> {
  const profile = "zozin-company";
  const workspaceRoot = path.resolve(input.writableRoot || input.cwd);
  const home = os.homedir();
  const filesystem: Record<string, unknown> = {
    ":minimal": "read",
    ":workspace_roots": {
      ".": input.writableRoot ? "write" : "read"
    },
    glob_scan_max_depth: 12
  };
  for (const sensitive of [
    ".ssh",
    ".gnupg",
    ".aws",
    ".azure",
    ".kube",
    ".codex",
    path.join("AppData", "Local", "Google", "Chrome", "User Data"),
    path.join("AppData", "Local", "Microsoft", "Edge", "User Data"),
    path.join("AppData", "Roaming", "Mozilla", "Firefox", "Profiles")
  ]) {
    filesystem[path.join(home, sensitive)] = "deny";
  }
  const approved = new Set(approvedSensitivePaths.map((value) => path.resolve(value).toLowerCase()));
  for (const sensitive of discoverSensitivePaths(workspaceRoot)) {
    if (approved.has(path.resolve(sensitive).toLowerCase())) continue;
    filesystem[sensitive] = "deny";
  }
  for (const allowed of approvedSensitivePaths) filesystem[allowed] = "read";
  const config: Record<string, unknown> = {
    features: { shell_tool: Boolean(input.writableRoot) },
    default_permissions: profile,
    permissions: {
      [profile]: {
        extends: input.writableRoot ? ":workspace" : ":read-only",
        workspace_roots: { [workspaceRoot]: true },
        filesystem,
        network: { enabled: false }
      }
    }
  };
  if (process.platform === "win32") {
    config.windows = { sandbox: "elevated" };
  }
  return config;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function extractAgentText(item: unknown): string {
  if (!item || typeof item !== "object") return "";
  const record = item as Record<string, unknown>;
  if (typeof record.text === "string") return record.text;
  if (typeof record.content === "string") return record.content;
  if (Array.isArray(record.content)) {
    return record.content
      .map((part) => {
        if (!part || typeof part !== "object") return "";
        const value = part as Record<string, unknown>;
        return asString(value.text) || asString(value.content);
      })
      .filter(Boolean)
      .join("\n");
  }
  return "";
}

export class AppServerClient extends EventEmitter {
  private process?: ChildProcessWithoutNullStreams;
  private nextId = 1;
  private readonly pending = new Map<number | string, PendingRequest>();
  private readonly activeTurns = new Map<string, ActiveTurn>();
  private startPromise?: Promise<void>;
  private available = false;
  private detail = "아직 연결하지 않았습니다.";

  constructor(
    private readonly mcpServerPath: string,
    private readonly dataDir: string
  ) {
    super();
  }

  private get scopeFilePath(): string {
    return path.join(this.dataDir, "company-file-scope-tokens.json");
  }

  status(): { available: boolean; detail: string } {
    return { available: this.available, detail: this.detail };
  }

  async start(): Promise<void> {
    if (this.startPromise) return this.startPromise;
    this.startPromise = this.startProcess();
    return this.startPromise;
  }

  private async startProcess(): Promise<void> {
    const invocation = codexCommand();
    const commandConfig = `mcp_servers.company_files.command=${JSON.stringify(findNodeCommand())}`;
    const argsConfig = `mcp_servers.company_files.args=${JSON.stringify([this.mcpServerPath])}`;
    const grantsConfig = `mcp_servers.company_files.env.ZOZIN_GRANTS_FILE=${JSON.stringify(
      path.join(this.dataDir, "sensitive-read-grants.json")
    )}`;
    const scopesConfig = `mcp_servers.company_files.env.ZOZIN_SCOPES_FILE=${JSON.stringify(
      this.scopeFilePath
    )}`;
    this.process = spawn(
      invocation.command,
      [
        ...invocation.args,
        "app-server",
        "--stdio",
        "-c",
        commandConfig,
        "-c",
        argsConfig,
        "-c",
        grantsConfig,
        "-c",
        scopesConfig
      ],
      {
        cwd: process.cwd(),
        env: {
          ...process.env,
          ZOZIN_GRANTS_FILE: path.join(this.dataDir, "sensitive-read-grants.json")
        },
        stdio: ["pipe", "pipe", "pipe"],
        windowsHide: true
      }
    );

    this.process.on("error", (error) => this.failAll(error));
    this.process.on("exit", (code) => {
      this.available = false;
      this.detail = `app-server가 종료되었습니다. code=${code ?? "unknown"}`;
      this.failAll(new Error(this.detail));
      this.emit("status", this.status());
    });
    this.process.stderr.on("data", (chunk) => {
      const line = String(chunk).trim();
      if (line) this.emit("log", line);
    });

    const lines = readline.createInterface({ input: this.process.stdout });
    lines.on("line", (line) => {
      try {
        this.handle(JSON.parse(line) as RpcMessage);
      } catch {
        this.emit("log", `app-server JSON 해석 실패: ${line.slice(0, 240)}`);
      }
    });

    try {
      await this.request("initialize", {
        clientInfo: {
          name: "zozincompany",
          title: "조진컴퍼니",
          version: "1.0.0"
        },
        capabilities: { experimentalApi: true }
      });
      this.notify("initialized", {});
      this.available = true;
      this.detail = "Codex app-server stdio 연결됨";
      this.emit("status", this.status());
    } catch (error) {
      this.available = false;
      this.detail = error instanceof Error ? error.message : String(error);
      throw error;
    }
  }

  private failAll(error: Error): void {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.pending.clear();
    for (const turn of this.activeTurns.values()) turn.reject(error);
    this.activeTurns.clear();
  }

  private handle(message: RpcMessage): void {
    if (message.id !== undefined && (message.result || message.error) && !message.method) {
      const pending = this.pending.get(message.id);
      if (!pending) return;
      clearTimeout(pending.timer);
      this.pending.delete(message.id);
      if (message.error) pending.reject(new Error(message.error.message || "app-server request failed"));
      else pending.resolve(message.result || {});
      return;
    }

    if (message.id !== undefined && message.method) {
      this.handleServerRequest(message);
      return;
    }

    if (!message.method) return;
    this.emit("notification", message);
    const params = message.params || {};
    if (message.method === "item/agentMessage/delta") {
      const turnId = asString(params.turnId);
      const active = this.activeTurns.get(turnId);
      if (active) {
        active.text += asString(params.delta);
        this.emit("delta", { turnId, delta: asString(params.delta) });
      }
    }
    if (message.method === "item/completed") {
      const turnId = asString(params.turnId);
      const active = this.activeTurns.get(turnId);
      const item = (params.item || {}) as Record<string, unknown>;
      const itemText = item.type === "agentMessage" ? extractAgentText(item) : "";
      if (active && itemText && !active.text.includes(itemText)) active.text += itemText;
    }
    if (message.method === "turn/completed") {
      const turn = (params.turn || {}) as Record<string, unknown>;
      const turnId = asString(turn.id) || asString(params.turnId);
      const active = this.activeTurns.get(turnId);
      if (!active) return;
      this.activeTurns.delete(turnId);
      const status = asString(turn.status);
      const error = turn.error as Record<string, unknown> | undefined;
      if (status === "failed" || error) {
        active.reject(new Error(asString(error?.message) || "Codex turn failed"));
      } else {
        active.resolve(active.text.trim() || "업무를 완료했습니다.");
      }
    }
  }

  private handleServerRequest(message: RpcMessage): void {
    if (!this.process || message.id === undefined) return;
    this.emit("serverRequest", message);
    const method = message.method || "";
    if (method === "mcpServer/elicitation/request") {
      const params = message.params || {};
      const meta = (params._meta || {}) as Record<string, unknown>;
      const allowCompanyFiles =
        params.serverName === "company_files" &&
        meta.codex_approval_kind === "mcp_tool_call";
      this.process.stdin.write(
        `${JSON.stringify({
          id: message.id,
          result: {
            action: allowCompanyFiles ? "accept" : "decline",
            content: allowCompanyFiles ? {} : null
          }
        })}\n`
      );
      if (!allowCompanyFiles) this.emit("approval-blocked", { method, params });
      return;
    }
    if (method.includes("requestApproval") || method.includes("elicitation")) {
      this.process.stdin.write(
        `${JSON.stringify({ id: message.id, result: { decision: "decline" } })}\n`
      );
      this.emit("approval-blocked", { method, params: message.params });
      return;
    }
    this.process.stdin.write(
      `${JSON.stringify({ id: message.id, error: { code: -32601, message: "Unsupported client request" } })}\n`
    );
  }

  private request(method: string, params: Record<string, unknown>, timeoutMs = 20_000): Promise<Record<string, unknown>> {
    if (!this.process) return Promise.reject(new Error("app-server process is not running"));
    const id = this.nextId++;
    const request = { method, id, params };
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`${method} timed out`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.process?.stdin.write(`${JSON.stringify(request)}\n`);
    });
  }

  private notify(method: string, params: Record<string, unknown>): void {
    this.process?.stdin.write(`${JSON.stringify({ method, params })}\n`);
  }

  async listModels(): Promise<CodexModel[]> {
    await this.start();
    try {
      const result = await this.request("model/list", { limit: 50, includeHidden: false });
      const data = Array.isArray(result.data) ? result.data : [];
      return data.map((entry) => {
        const model = entry as Record<string, unknown>;
        return {
          id: asString(model.id) || asString(model.model),
          displayName: asString(model.displayName) || asString(model.id),
          isDefault: Boolean(model.isDefault),
          defaultReasoningEffort: asString(model.defaultReasoningEffort),
          supportedReasoningEfforts: Array.isArray(model.supportedReasoningEfforts)
            ? (model.supportedReasoningEfforts as Array<{ reasoningEffort: string; description?: string }>)
            : []
        };
      });
    } catch {
      return [{ id: "default", displayName: "Codex 기본 모델", isDefault: true }];
    }
  }

  async runTurn(input: RunTurnInput): Promise<RunTurnResult> {
    await this.start();
    let threadId = input.threadId;
    const threadConfiguration = permissionConfig(
      input,
      this.approvedSensitivePaths(input.employeeId, input.workItemId)
    );
    if (!threadId) {
      const params: Record<string, unknown> = {
        cwd: path.resolve(input.cwd),
        approvalPolicy: "never",
        config: threadConfiguration,
        permissions: "zozin-company"
      };
      if (input.model && input.model !== "default") params.model = input.model;
      const result = await this.request("thread/start", params);
      const thread = (result.thread || {}) as Record<string, unknown>;
      threadId = asString(thread.id);
    } else {
      try {
        await this.request("thread/resume", {
          threadId,
          cwd: path.resolve(input.cwd),
          approvalPolicy: "never",
          config: threadConfiguration,
          permissions: "zozin-company"
        });
      } catch {
        threadId = undefined;
        return this.runTurn({ ...input, threadId: undefined });
      }
    }
    if (!threadId) throw new Error("Codex thread id was not returned");

    const params: Record<string, unknown> = {
      threadId,
      input: [],
      cwd: path.resolve(input.cwd),
      approvalPolicy: "never"
    };
    if (input.model && input.model !== "default") params.model = input.model;
    if (input.effort && input.effort !== "default") params.effort = input.effort;

    const scopeToken = this.registerScope(input.employeeId, input.workItemId);
    params.input = [
      {
        type: "text",
        text: `${input.prompt}

[조진컴퍼니 내부 파일 도구 범위]
- company_files 도구를 호출할 때마다 scopeToken 인수에 다음 값을 넣는다: ${scopeToken}
- 이 토큰은 도구 인수 외에는 출력하거나 설명하지 않는다.
- 셸 도구가 없거나 프로젝트 밖 읽기가 필요하면 company_files만 사용한다.`
      }
    ];
    try {
      const result = await this.request("turn/start", params);
      const turn = (result.turn || {}) as Record<string, unknown>;
      const turnId = asString(turn.id);
      if (!turnId) throw new Error("Codex turn id was not returned");
      const content = await new Promise<string>((resolve, reject) => {
        this.activeTurns.set(turnId, { resolve, reject, text: "" });
      });
      return { threadId, turnId, content };
    } finally {
      this.revokeScope(scopeToken);
    }
  }

  private approvedSensitivePaths(employeeId: string, workItemId: string): string[] {
    try {
      const filePath = path.join(this.dataDir, "sensitive-read-grants.json");
      const grants = JSON.parse(readFileSync(filePath, "utf8")) as Array<{
        path: string;
        employeeId: string;
        workItemId?: string;
        expiresAt: string;
      }>;
      return grants
        .filter(
          (grant) =>
            grant.employeeId === employeeId &&
            (!grant.workItemId || grant.workItemId === workItemId) &&
            new Date(grant.expiresAt).getTime() > Date.now()
        )
        .map((grant) => grant.path);
    } catch {
      return [];
    }
  }

  private registerScope(employeeId: string, workItemId: string): string {
    const token = randomBytes(24).toString("hex");
    mkdirSync(this.dataDir, { recursive: true });
    let scopes: Array<{
      token: string;
      employeeId: string;
      workItemId: string;
      expiresAt: string;
    }> = [];
    try {
      scopes = JSON.parse(readFileSync(this.scopeFilePath, "utf8")) as typeof scopes;
    } catch {
      // The scope file is created on the first turn.
    }
    scopes = scopes.filter((scope) => new Date(scope.expiresAt).getTime() > Date.now());
    scopes.push({
      token,
      employeeId,
      workItemId,
      expiresAt: new Date(Date.now() + 2 * 60 * 60_000).toISOString()
    });
    writeFileSync(this.scopeFilePath, JSON.stringify(scopes, null, 2), "utf8");
    return token;
  }

  private revokeScope(token: string): void {
    try {
      const scopes = JSON.parse(readFileSync(this.scopeFilePath, "utf8")) as Array<{
        token: string;
        expiresAt: string;
      }>;
      writeFileSync(
        this.scopeFilePath,
        JSON.stringify(
          scopes.filter(
            (scope) =>
              scope.token !== token &&
              new Date(scope.expiresAt).getTime() > Date.now()
          ),
          null,
          2
        ),
        "utf8"
      );
    } catch {
      // A disconnected process will expire any stale scope automatically.
    }
  }

  async interrupt(threadId: string, turnId: string): Promise<void> {
    await this.request("turn/interrupt", { threadId, turnId });
  }

  close(): void {
    this.process?.kill();
    this.process = undefined;
  }
}
