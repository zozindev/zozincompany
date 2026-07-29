import { readFile } from "node:fs/promises";
import readline from "node:readline";
import { CompanyFileService } from "./service.js";

interface RpcRequest {
  jsonrpc?: string;
  id?: number | string;
  method: string;
  params?: Record<string, unknown>;
}

const grantsFile = process.env.ZOZIN_GRANTS_FILE || "";
const scopesFile = process.env.ZOZIN_SCOPES_FILE || "";

function send(payload: unknown): void {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

function tool(name: string, description: string, properties: Record<string, unknown>, required: string[]) {
  return {
    name,
    description,
    inputSchema: {
      type: "object",
      properties: {
        scopeToken: {
          type: "string",
          description: "Opaque turn scope token supplied in the current company instruction"
        },
        ...properties
      },
      required: ["scopeToken", ...required],
      additionalProperties: false
    }
  };
}

const tools = [
  tool(
    "company_list_directory",
    "List an absolute local directory without modifying it. Sensitive file contents still require representative approval.",
    { path: { type: "string", description: "Absolute directory path" } },
    ["path"]
  ),
  tool(
    "company_read_text",
    "Read an absolute local text file. Sensitive paths return an approval-required error unless a scoped grant exists.",
    { path: { type: "string" }, maxBytes: { type: "number", minimum: 1, maximum: 1000000 } },
    ["path"]
  ),
  tool(
    "company_search_paths",
    "Search file and directory names below an absolute local root. This is on-demand and does not create an index.",
    {
      root: { type: "string" },
      query: { type: "string" },
      maxResults: { type: "number", minimum: 1, maximum: 250 },
      maxDepth: { type: "number", minimum: 1, maximum: 12 }
    },
    ["root", "query"]
  ),
  tool(
    "company_find_in_text",
    "Find matching lines in an absolute local text file without modifying it.",
    {
      path: { type: "string" },
      query: { type: "string" },
      maxMatches: { type: "number", minimum: 1, maximum: 100 }
    },
    ["path", "query"]
  )
];

async function callTool(name: string, args: Record<string, unknown>) {
  const scopes = JSON.parse(await readFile(scopesFile, "utf8")) as Array<{
    token: string;
    employeeId: string;
    workItemId: string;
    expiresAt: string;
  }>;
  const scope = scopes.find(
    (candidate) =>
      candidate.token === String(args.scopeToken) &&
      new Date(candidate.expiresAt).getTime() > Date.now()
  );
  if (!scope) throw new Error("INVALID_OR_EXPIRED_COMPANY_FILE_SCOPE");
  const service = new CompanyFileService(
    grantsFile,
    scope.employeeId,
    scope.workItemId
  );
  if (name === "company_list_directory") return service.listDirectory(String(args.path));
  if (name === "company_read_text") return service.readText(String(args.path), Number(args.maxBytes || 1_000_000));
  if (name === "company_search_paths") {
    return service.search(String(args.root), String(args.query), {
      maxResults: Number(args.maxResults || 100),
      maxDepth: Number(args.maxDepth || 6)
    });
  }
  if (name === "company_find_in_text") {
    return service.findInText(String(args.path), String(args.query), Number(args.maxMatches || 50));
  }
  throw new Error(`UNKNOWN_TOOL:${name}`);
}

async function handle(request: RpcRequest): Promise<void> {
  if (request.method === "notifications/initialized") return;
  if (request.id === undefined) return;
  try {
    if (request.method === "initialize") {
      send({
        jsonrpc: "2.0",
        id: request.id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "zozincompany-files", version: "1.0.0" }
        }
      });
      return;
    }
    if (request.method === "tools/list") {
      send({ jsonrpc: "2.0", id: request.id, result: { tools } });
      return;
    }
    if (request.method === "tools/call") {
      const params = request.params || {};
      const result = await callTool(String(params.name), (params.arguments || {}) as Record<string, unknown>);
      send({
        jsonrpc: "2.0",
        id: request.id,
        result: { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] }
      });
      return;
    }
    send({ jsonrpc: "2.0", id: request.id, error: { code: -32601, message: "Method not found" } });
  } catch (error) {
    send({
      jsonrpc: "2.0",
      id: request.id,
      result: {
        isError: true,
        content: [{ type: "text", text: error instanceof Error ? error.message : String(error) }]
      }
    });
  }
}

const lines = readline.createInterface({ input: process.stdin });
lines.on("line", (line) => {
  try {
    handle(JSON.parse(line) as RpcRequest).catch(() => {});
  } catch {
    // Ignore malformed input from a disconnected client.
  }
});
