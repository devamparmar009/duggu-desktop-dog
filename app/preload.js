const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('dugguHost', {
  setInteractive: (v) => ipcRenderer.send('interactive', !!v),
  getSettings: () => ipcRenderer.invoke('settings'),
  onCall: (cb) => ipcRenderer.on('call', (_e, d) => cb(d)),
  onSettings: (cb) => ipcRenderer.on('settings', (_e, d) => cb(d)),
  onCommand: (cb) => ipcRenderer.on('command', (_e, d) => cb(d)),
});
