const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('plannerNative', {
  platform: 'electron',
  os: process.platform,
  http: (req) => ipcRenderer.invoke('planner:http', req),
});
