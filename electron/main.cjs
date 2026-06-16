const { app, BrowserWindow, shell } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const port = process.env.PORT || "4317";
const host = "127.0.0.1";
const appRoot = path.resolve(__dirname, "..");

let mainWindow;

async function waitForServer() {
  const url = `http://${host}:${port}/api/health`;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Local zozincompany server did not start in time.");
}

async function startServer() {
  process.env.HOST = host;
  process.env.PORT = port;
  process.env.ZOZINCOMPANY_APP_ROOT = appRoot;
  process.env.ZOZINCOMPANY_DATA_DIR = app.getPath("userData");
  await import(pathToFileURL(path.join(appRoot, "server", "index.js")).href);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1040,
    minHeight: 720,
    title: "zozincompany",
    backgroundColor: "#f1f3ee",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.loadURL(`http://${host}:${port}`);
}

app.whenReady().then(async () => {
  await startServer();
  await waitForServer();
  createWindow();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
