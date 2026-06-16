import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

export const rootDir = process.env.ZOZINCOMPANY_APP_ROOT || process.cwd();
export const dataDir = process.env.ZOZINCOMPANY_DATA_DIR || rootDir;
export const runsDir = path.join(dataDir, "runs");
export const workspaceRoot = path.join(dataDir, "workspace");
export const assetsDir = path.join(dataDir, "assets");

export async function ensureDataDirs() {
  await mkdir(runsDir, { recursive: true });
  await mkdir(workspaceRoot, { recursive: true });
  await mkdir(assetsDir, { recursive: true });
}

export function runFile(runId) {
  return path.join(runsDir, `${runId}.json`);
}

export function runWorkspace(runId) {
  return path.join(workspaceRoot, runId);
}

export async function saveRun(run) {
  await writeFile(runFile(run.runId), JSON.stringify(run, null, 2), "utf8");
}

export async function readRun(runId) {
  const raw = await readFile(runFile(runId), "utf8");
  return JSON.parse(raw);
}

export async function listRuns() {
  await ensureDataDirs();
  const files = await readdir(runsDir);
  const runs = [];
  for (const file of files.filter((name) => name.endsWith(".json"))) {
    try {
      runs.push(JSON.parse(await readFile(path.join(runsDir, file), "utf8")));
    } catch {
      // Ignore malformed local generated run files.
    }
  }
  return runs.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}
