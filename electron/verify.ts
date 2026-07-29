import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { app, BrowserWindow } from "electron";
import { startServer } from "../server/index.js";

const dataDir = mkdtempSync(path.join(os.tmpdir(), "zozincompany-desktop-"));
const screenshotDirectory = path.resolve("tmp");
const screenshotPath = path.join(screenshotDirectory, "desktop-verification.png");

async function verify(): Promise<void> {
  process.env.PORT = "4317";
  process.env.ZOZINCOMPANY_APP_ROOT = process.cwd();
  process.env.ZOZINCOMPANY_DATA_DIR = dataDir;
  process.env.ZOZINCOMPANY_SESSION_TOKEN = "";
  const server = await startServer();
  const window = new BrowserWindow({
    width: 1500,
    height: 940,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  const consoleErrors: string[] = [];
  window.webContents.on("console-message", (_event, level, message) => {
    if (level >= 3) consoleErrors.push(message);
  });
  await window.loadURL(server.url);
  await new Promise((resolve) => setTimeout(resolve, 800));

  const result = await window.webContents.executeJavaScript(`
    (() => {
      const text = document.body.innerText.trim();
      const employees = document.querySelectorAll('.employee-sprite').length;
      const overlay = Boolean(document.querySelector('.vite-error-overlay, #webpack-dev-server-client-overlay'));
      const labels = Array.from(document.querySelectorAll('button')).map((button) => button.textContent?.trim()).filter(Boolean);
      return { textLength: text.length, employees, overlay, labels: labels.slice(0, 12), title: document.title };
    })()
  `) as {
    textLength: number;
    employees: number;
    overlay: boolean;
    labels: string[];
    title: string;
  };
  mkdirSync(screenshotDirectory, { recursive: true });
  const image = await window.webContents.capturePage();
  writeFileSync(screenshotPath, image.toPNG());

  const report = {
    ...result,
    consoleErrors,
    screenshotPath
  };
  console.log(JSON.stringify(report, null, 2));
  window.destroy();
  await server.close();
  if (
    result.textLength === 0 ||
    result.employees !== 20 ||
    result.overlay ||
    consoleErrors.length > 0
  ) {
    throw new Error("Desktop verification failed");
  }
}

app.whenReady()
  .then(verify)
  .then(() => app.quit())
  .catch((error) => {
    console.error(error);
    app.exit(1);
  })
  .finally(() => {
    rmSync(dataDir, { recursive: true, force: true });
  });
