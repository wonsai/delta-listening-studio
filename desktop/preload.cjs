const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('deltaDesktop', {
  capabilities: () => ipcRenderer.invoke('vault:capabilities'),
  saveProject: (req) => ipcRenderer.invoke('vault:save', req),
  openProject: () => ipcRenderer.invoke('vault:open'),
  unlockProject: (password) => ipcRenderer.invoke('vault:unlock', password),
  llmStatus: () => ipcRenderer.invoke('llm:status'),
  llmChooseModel: () => ipcRenderer.invoke('llm:chooseModel'),
  llmComplete: (req) => ipcRenderer.invoke('llm:complete', req),
  llmCancel: (id) => ipcRenderer.invoke('llm:cancel', id),
  llmDownload: () => ipcRenderer.invoke('llm:download'),
  llmCancelDownload: () => ipcRenderer.invoke('llm:cancelDownload'),
  onLlmDownloadProgress: (cb) => {
    const fn = (_e, m) => cb(m);
    ipcRenderer.on('llm:downloadProgress', fn);
    return () => ipcRenderer.removeListener('llm:downloadProgress', fn);
  },
  onLlmProgress: (cb) => {
    const fn = (_e, m) => cb(m);
    ipcRenderer.on('llm:progress', fn);
    return () => ipcRenderer.removeListener('llm:progress', fn);
  },
});
