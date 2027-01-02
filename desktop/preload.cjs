const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('deltaDesktop', {
  capabilities: () => ipcRenderer.invoke('vault:capabilities'),
  saveProject: (req) => ipcRenderer.invoke('vault:save', req),
  openProject: () => ipcRenderer.invoke('vault:open'),
  unlockProject: (password) => ipcRenderer.invoke('vault:unlock', password),
  llmStatus: () => ipcRenderer.invoke('llm:status'),
  llmComplete: (req) => ipcRenderer.invoke('llm:complete', req),
  llmCancel: (id) => ipcRenderer.invoke('llm:cancel', id),
  llmStop: () => ipcRenderer.invoke('llm:stop'),
  tutorialSeen: () => ipcRenderer.invoke('app:tutorialSeen'),
  setTutorialSeen: () => ipcRenderer.invoke('app:setTutorialSeen'),
  openManual: () => ipcRenderer.invoke('app:openManual'),
  feedback: () => ipcRenderer.invoke('app:feedback'),
  onShowTutorial: (cb) => {
    const fn = () => cb();
    ipcRenderer.on('app:showTutorial', fn);
    return () => ipcRenderer.removeListener('app:showTutorial', fn);
  },
  hqStatus: () => ipcRenderer.invoke('hq:status'),
  hqSetEnabled: (on) => ipcRenderer.invoke('hq:setEnabled', on),
  hqSynthesize: (req) => ipcRenderer.invoke('hq:synthesize', req),
  hqCancel: () => ipcRenderer.invoke('hq:cancel'),
  hqDownload: () => ipcRenderer.invoke('hq:download'),
  hqCancelDownload: () => ipcRenderer.invoke('hq:cancelDownload'),
  onHqProgress: (cb) => {
    const fn = (_e, m) => cb(m);
    ipcRenderer.on('hq:progress', fn);
    return () => ipcRenderer.removeListener('hq:progress', fn);
  },
  onHqDownloadProgress: (cb) => {
    const fn = (_e, m) => cb(m);
    ipcRenderer.on('hq:downloadProgress', fn);
    return () => ipcRenderer.removeListener('hq:downloadProgress', fn);
  },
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
