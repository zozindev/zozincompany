import { randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";
import { startServer } from "../server/index.js";

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
const host = "127.0.0.1";
const port = Number(process.env.PORT || 4317);
const sessionToken = randomBytes(24).toString("hex");
let mainWindow: BrowserWindow | undefined;
let closeServer: (() => Promise<void>) | undefined;

function safeExternalUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function createWindow(url: string): void {
  mainWindow = new BrowserWindow({
    width: 1500,
    height: 940,
    minWidth: 1080,
    minHeight: 720,
    title: "조진컴퍼니",
    backgroundColor: "#111923",
    show: false,
    webPreferences: {
      preload: path.join(moduleDirectory, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      additionalArguments: [`--zozin-session=${sessionToken}`]
    }
  });
  mainWindow.setMenuBarVisibility(false);
  mainWindow.webContents.setWindowOpenHandler(({ url: target }) => {
    if (safeExternalUrl(target)) shell.openExternal(target);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, target) => {
    if (!target.startsWith(url)) event.preventDefault();
  });
  mainWindow.once("ready-to-show", () => mainWindow?.show());
  mainWindow.loadURL(process.env.ZOZIN_DEV_URL || url);
}

ipcMain.handle("zozin:select-project-directory", async () => {
  const result = await dialog.showOpenDialog(mainWindow!, {
    title: "프로젝트 폴더 선택",
    properties: ["openDirectory", "createDirectory"]
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle("zozin:reveal-path", async (_event, targetPath: string) => {
  shell.showItemInFolder(targetPath);
});

app.whenReady().then(async () => {
  process.env.HOST = host;
  process.env.PORT = String(port);
  process.env.ZOZINCOMPANY_APP_ROOT = app.getAppPath();
  process.env.ZOZINCOMPANY_DATA_DIR = path.join(app.getPath("userData"), "company-data-v1");
  process.env.ZOZINCOMPANY_SESSION_TOKEN = sessionToken;
  const server = await startServer();
  closeServer = server.close;
  createWindow(server.url);
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow(`http://${host}:${port}`);
});

app.on("before-quit", () => {
  closeServer?.().catch(() => {});
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
