const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("deskAPI", {
  openVSCode: () => ipcRenderer.invoke("open-vscode"),
  openTerminal: () => ipcRenderer.invoke("open-terminal")
});
