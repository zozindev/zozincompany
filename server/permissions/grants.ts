import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { canonicalPath } from "./sensitive-paths.js";

interface SensitiveGrant {
  path: string;
  employeeId: string;
  workItemId?: string;
  expiresAt: string;
}

export class SensitiveGrantStore {
  readonly filePath: string;

  constructor(private readonly dataDir: string) {
    this.filePath = path.join(dataDir, "sensitive-read-grants.json");
  }

  private async read(): Promise<SensitiveGrant[]> {
    try {
      return JSON.parse(await readFile(this.filePath, "utf8")) as SensitiveGrant[];
    } catch {
      return [];
    }
  }

  async grant(input: Omit<SensitiveGrant, "path" | "expiresAt"> & { path: string; ttlMinutes?: number }): Promise<void> {
    await mkdir(this.dataDir, { recursive: true });
    const grants = (await this.read()).filter((grant) => new Date(grant.expiresAt).getTime() > Date.now());
    grants.push({
      path: canonicalPath(input.path),
      employeeId: input.employeeId,
      workItemId: input.workItemId,
      expiresAt: new Date(Date.now() + (input.ttlMinutes ?? 30) * 60_000).toISOString()
    });
    await writeFile(this.filePath, JSON.stringify(grants, null, 2), "utf8");
  }
}
