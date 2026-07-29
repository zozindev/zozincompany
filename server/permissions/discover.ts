import { readdirSync } from "node:fs";
import path from "node:path";
import { isSensitivePath } from "./sensitive-paths.js";

export function discoverSensitivePaths(
  root: string,
  maxResults = 500,
  maxDepth = 10
): string[] {
  const results: string[] = [];
  const queue: Array<{ directory: string; depth: number }> = [
    { directory: path.resolve(root), depth: 0 }
  ];
  const skipped = new Set(["node_modules", ".git", "dist", "build", ".next"]);
  while (queue.length && results.length < maxResults) {
    const current = queue.shift();
    if (!current) break;
    let entries;
    try {
      entries = readdirSync(current.directory, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (results.length >= maxResults) break;
      const fullPath = path.join(current.directory, entry.name);
      if (isSensitivePath(fullPath)) {
        results.push(fullPath);
        continue;
      }
      if (
        entry.isDirectory() &&
        current.depth < maxDepth &&
        !skipped.has(entry.name.toLowerCase())
      ) {
        queue.push({ directory: fullPath, depth: current.depth + 1 });
      }
    }
  }
  return results;
}
