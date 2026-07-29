import { existsSync, realpathSync } from "node:fs";
import path from "node:path";

const sensitiveSegments = [
  ".ssh",
  ".gnupg",
  ".aws",
  ".azure",
  ".kube",
  ".codex",
  "appdata/local/google/chrome/user data",
  "appdata/roaming/mozilla/firefox/profiles",
  "appdata/local/microsoft/edge/user data"
];

const sensitiveNames = [
  ".env",
  "auth.json",
  "credentials",
  "credentials.json",
  "id_rsa",
  "id_ed25519",
  "known_hosts",
  "config.toml",
  "sensitive-read-grants.json",
  "company-file-scope-tokens.json"
];

const sensitiveExtensions = new Set([".pem", ".key", ".p12", ".pfx", ".crt", ".cer"]);

export function canonicalPath(value: string): string {
  const resolved = path.resolve(value);
  const canonical = existsSync(resolved) ? realpathSync.native(resolved) : resolved;
  return process.platform === "win32" ? canonical.toLowerCase() : canonical;
}

export function isInsideRoot(candidate: string, root: string): boolean {
  const normalizedCandidate = canonicalPath(candidate);
  const normalizedRoot = canonicalPath(root);
  const relative = path.relative(normalizedRoot, normalizedCandidate);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

export function isSensitivePath(value: string): boolean {
  const normalized = canonicalPath(value).replaceAll("\\", "/");
  const base = path.basename(normalized).toLowerCase();
  const extension = path.extname(base).toLowerCase();
  if (sensitiveNames.includes(base)) return true;
  if (base.startsWith(".env.")) return true;
  if (base.includes("token") || base.includes("secret")) return true;
  if (sensitiveExtensions.has(extension)) return true;
  return sensitiveSegments.some((segment) => normalized.includes(`/${segment}/`) || normalized.endsWith(`/${segment}`));
}
