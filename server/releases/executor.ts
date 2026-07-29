import { spawn } from "node:child_process";

function redact(value: string): string {
  return value
    .replace(/Authorization:\s*Bearer\s+\S+/gi, "Authorization: Bearer [redacted]")
    .replace(/(api[_-]?key|token|secret)\s*[:=]\s*\S+/gi, "$1=[redacted]");
}

export interface CommandResult {
  exitCode: number | null;
  output: string;
}

export function executeApprovedCommand(
  command: string,
  cwd: string,
  timeoutMs = 30 * 60_000
): Promise<CommandResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, {
      cwd,
      shell: true,
      windowsHide: true,
      env: process.env
    });
    let output = "";
    const collect = (chunk: Buffer | string) => {
      output += String(chunk);
      if (output.length > 2_000_000) output = output.slice(-2_000_000);
    };
    child.stdout?.on("data", collect);
    child.stderr?.on("data", collect);
    const timer = setTimeout(() => child.kill("SIGTERM"), timeoutMs);
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ exitCode: code, output: redact(output.trim()) });
    });
  });
}
