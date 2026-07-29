import { fileURLToPath } from "node:url";
import path from "node:path";
import express from "express";
import { createApp } from "./app.js";
import { AppServerClient } from "./codex/AppServerClient.js";
import { CompanyEventBus } from "./events.js";
import { SensitiveGrantStore } from "./permissions/grants.js";
import { Scheduler } from "./scheduler/Scheduler.js";
import { CompanyStore } from "./store.js";

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
const appRoot = process.env.ZOZINCOMPANY_APP_ROOT || path.resolve(moduleDirectory, "../..", "..");
const dataDir = process.env.ZOZINCOMPANY_DATA_DIR || path.join(appRoot, ".local-data");
const host = "127.0.0.1";
const port = Number(process.env.PORT || 4317);

export async function startServer() {
  const sessionToken = process.env.ZOZINCOMPANY_SESSION_TOKEN || "";
  const store = new CompanyStore(dataDir);
  const events = new CompanyEventBus();
  const mcpServerPath = path.join(moduleDirectory, "company-files", "mcp.js");
  const codex = new AppServerClient(mcpServerPath, dataDir);
  const grants = new SensitiveGrantStore(dataDir);
  const scheduler = new Scheduler(store, events, codex, appRoot);
  scheduler.recover();

  codex.on("status", (status) => events.emit("runtime.codex", status));
  codex.on("delta", (payload) => events.emit("codex.delta", payload));
  codex.on("log", (message) => events.emit("codex.log", { message }));
  codex.start().catch(() => {});

  const app = createApp({
    store,
    events,
    codex,
    scheduler,
    grants,
    dataDir,
    appRoot,
    sessionToken
  });

  const rendererDirectory = path.join(appRoot, "dist", "renderer");
  app.use(express.static(rendererDirectory));
  app.get("*path", (_request, response) => response.sendFile(path.join(rendererDirectory, "index.html")));

  return new Promise<{ url: string; close: () => Promise<void> }>((resolve, reject) => {
    const server = app.listen(port, host, () => {
      resolve({
        url: `http://${host}:${port}`,
        close: () =>
          new Promise((done, fail) => {
            events.closeClients();
            codex.close();
            store.close();
            server.close((error) => (error ? fail(error) : done()));
          })
      });
    });
    server.on("error", (error) => {
      codex.close();
      store.close();
      reject(error);
    });
  });
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  startServer()
    .then(({ url }) => console.log(`zozincompany server listening on ${url}`))
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
}
