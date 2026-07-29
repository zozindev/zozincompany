import { createReadStream, existsSync } from "node:fs";
import { lstat, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";
import { canonicalPath, isSensitivePath } from "../permissions/sensitive-paths.js";

interface GrantRecord {
  path: string;
  employeeId: string;
  workItemId?: string;
  expiresAt: string;
}

export class CompanyFileService {
  constructor(
    private readonly grantsFile: string,
    private readonly employeeId = "",
    private readonly workItemId = ""
  ) {}

  private async grants(): Promise<GrantRecord[]> {
    try {
      return JSON.parse(await readFile(this.grantsFile, "utf8")) as GrantRecord[];
    } catch {
      return [];
    }
  }

  private async assertReadable(targetPath: string): Promise<string> {
    const normalized = canonicalPath(targetPath);
    if (!isSensitivePath(normalized)) return normalized;
    const now = Date.now();
    const allowed = (await this.grants()).some(
      (grant) =>
        grant.path === normalized &&
        (!this.employeeId || grant.employeeId === this.employeeId) &&
        (!this.workItemId || !grant.workItemId || grant.workItemId === this.workItemId) &&
        new Date(grant.expiresAt).getTime() > now
    );
    if (!allowed) {
      throw new Error(`SENSITIVE_READ_APPROVAL_REQUIRED:${targetPath}`);
    }
    return normalized;
  }

  async listDirectory(targetPath: string): Promise<Array<{ name: string; path: string; type: string; sensitive: boolean }>> {
    const normalized = await this.assertReadable(targetPath);
    const entries = await readdir(normalized, { withFileTypes: true });
    return entries.slice(0, 500).map((entry) => {
      const fullPath = path.join(normalized, entry.name);
      return {
        name: entry.name,
        path: fullPath,
        type: entry.isDirectory() ? "directory" : entry.isFile() ? "file" : "other",
        sensitive: isSensitivePath(fullPath)
      };
    });
  }

  async readText(targetPath: string, maxBytes = 1_000_000): Promise<{ path: string; content: string; truncated: boolean }> {
    const normalized = await this.assertReadable(targetPath);
    const info = await lstat(normalized);
    if (!info.isFile()) throw new Error("PATH_IS_NOT_A_FILE");
    const data = await readFile(normalized);
    return {
      path: normalized,
      content: data.subarray(0, maxBytes).toString("utf8"),
      truncated: data.length > maxBytes
    };
  }

  async search(
    root: string,
    query: string,
    options: { maxResults?: number; maxDepth?: number } = {}
  ): Promise<Array<{ path: string; type: "file" | "directory"; sensitive: boolean }>> {
    const normalizedRoot = await this.assertReadable(root);
    const maxResults = Math.min(options.maxResults ?? 100, 250);
    const maxDepth = Math.min(options.maxDepth ?? 6, 12);
    const needle = query.toLowerCase();
    const results: Array<{ path: string; type: "file" | "directory"; sensitive: boolean }> = [];
    const queue: Array<{ directory: string; depth: number }> = [{ directory: normalizedRoot, depth: 0 }];
    const skipped = new Set(["node_modules", ".git", "$recycle.bin", "system volume information"]);

    while (queue.length && results.length < maxResults) {
      const current = queue.shift();
      if (!current) break;
      let entries;
      try {
        entries = await readdir(current.directory, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        if (results.length >= maxResults) break;
        const fullPath = path.join(current.directory, entry.name);
        const sensitive = isSensitivePath(fullPath);
        if (entry.name.toLowerCase().includes(needle)) {
          results.push({
            path: fullPath,
            type: entry.isDirectory() ? "directory" : "file",
            sensitive
          });
        }
        if (
          entry.isDirectory() &&
          current.depth < maxDepth &&
          !sensitive &&
          !skipped.has(entry.name.toLowerCase())
        ) {
          queue.push({ directory: fullPath, depth: current.depth + 1 });
        }
      }
    }
    return results;
  }

  async findInText(targetPath: string, query: string, maxMatches = 50): Promise<Array<{ line: number; text: string }>> {
    const normalized = await this.assertReadable(targetPath);
    if (!existsSync(normalized)) throw new Error("FILE_NOT_FOUND");
    const input = createReadStream(normalized, { encoding: "utf8" });
    const lines = readline.createInterface({ input, crlfDelay: Infinity });
    const matches: Array<{ line: number; text: string }> = [];
    let number = 0;
    for await (const line of lines) {
      number += 1;
      if (line.toLowerCase().includes(query.toLowerCase())) {
        matches.push({ line: number, text: line.slice(0, 500) });
        if (matches.length >= maxMatches) break;
      }
    }
    return matches;
  }
}
