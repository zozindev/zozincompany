import { contextBridge, ipcRenderer } from "electron";

const prefix = "--zozin-session=";
const sessionToken =
  process.argv.find((argument) => argument.startsWith(prefix))?.slice(prefix.length) || "";

contextBridge.exposeInMainWorld("zozinDesktop", {
  sessionToken,
  selectProjectDirectory: () => ipcRenderer.invoke("zozin:select-project-directory"),
  revealPath: (targetPath: string) => ipcRenderer.invoke("zozin:reveal-path", targetPath)
});
