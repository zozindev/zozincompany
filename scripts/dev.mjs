import { spawn } from "node:child_process";

function run(command, args) {
  const child = spawn(command, args, {
    stdio: "inherit",
    windowsHide: true,
    shell: process.platform === "win32"
  });
  child.on("exit", (code) => {
    if (code && !shuttingDown) process.exitCode = code;
  });
  return child;
}

let shuttingDown = false;
const build = run("npm.cmd", ["run", "build:main"]);
await new Promise((resolve, reject) => {
  build.on("exit", (code) => (code === 0 ? resolve() : reject(new Error("main build failed"))));
});

const server = run("node", ["dist/main/server/index.js"]);
const client = run("npm.cmd", ["run", "dev:client"]);

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  server.kill();
  client.kill();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
