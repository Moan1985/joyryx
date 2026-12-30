// What JOYRYX's retro player window may ask of JOYRYX: the game it is playing, its save states and its settings.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('JXR', {
  ctx: () => ipcRenderer.invoke('retro:ctx'),
  ready: () => ipcRenderer.send('retro:ready'),
  saveState: (slot, data, png) => ipcRenderer.invoke('retro:saveState', slot, data, png),
  loadState: (slot) => ipcRenderer.invoke('retro:loadState', slot),
  states: () => ipcRenderer.invoke('retro:states'),
  ach: () => ipcRenderer.invoke('retro:ach'),
  setSettings: (patch, perSystem) => ipcRenderer.invoke('retro:setSettingsFromPlayer', patch, perSystem),
  quit: () => ipcRenderer.send('retro:quitNow'),
  onMenu: (fn) => ipcRenderer.on('retro:menu', () => fn()),
  onQuit: (fn) => ipcRenderer.on('retro:quit', () => fn())
});
