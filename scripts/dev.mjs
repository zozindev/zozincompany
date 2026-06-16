import { spawn } from "node:child_process";
import net from "node:net";

const commands = [
  ["server", "node", ["server/index.js"]],
  ["client", "node", ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--strictPort"]]
];

async function assertPortFree(port) {
  await new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", () => {
      reject(new Error(`Port ${port} is already in use. Stop the existing process and run npm run dev again.`));
    });
    server.once("listening", () => {
      server.close(resolve);
    });
    server.listen(port, "127.0.0.1");
  });
}

await assertPortFree(4317);
await assertPortFree(5173);

const children = commands.map(([name, command, args]) => {
  const child = spawn(command, args, {
    stdio: "inherit",
    env: { ...process.env, FORCE_COLOR: "1" }
  });

  child.on("exit", (code) => {
    if (code && code !== 0) {
      console.error(`${name} exited with code ${code}`);
      process.exitCode = code;
    }
  });

  return child;
});

function stop() {
  for (const child of children) {
    if (!child.killed) child.kill("SIGTERM");
  }
}

process.on("SIGINT", stop);
process.on("SIGTERM", stop);
