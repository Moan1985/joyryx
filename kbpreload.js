// The floating keyboard only sends letters and keys back to Joyryx's main process.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('kbApi', {
  on: (fn) => ipcRenderer.on('kb', (_e, d) => fn(d)),
  out: (d) => ipcRenderer.send('kb:out', d)
});
