const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('deltaDesktop', {
  capabilities: () => ipcRenderer.invoke('vault:capabilities'),
  saveProject: (req) => ipcRenderer.invoke('vault:save', req),
  openProject: () => ipcRenderer.invoke('vault:open'),
  unlockProject: (password) => ipcRenderer.invoke('vault:unlock', password),
});
