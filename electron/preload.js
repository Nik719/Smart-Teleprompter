const { contextBridge, ipcRenderer } = require('electron');

function on(channel, cb) {
  const fn = (_e, data) => cb(data);
  ipcRenderer.on(channel, fn);
  return () => ipcRenderer.removeListener(channel, fn);
}

contextBridge.exposeInMainWorld('api', {
  platform: process.platform,
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (patch) => ipcRenderer.invoke('settings:save', patch),
  getSessions: () => ipcRenderer.invoke('sessions:get'),
  saveSessions: (list) => ipcRenderer.invoke('sessions:save', list),
  importFile: () => ipcRenderer.invoke('import:file'),
  copyText: (text) => ipcRenderer.invoke('clipboard:write', text),
  startListening: (keyterms) => ipcRenderer.send('listen:start', keyterms),
  stopListening: () => ipcRenderer.send('listen:stop'),
  sendAudio: (chunk) => ipcRenderer.send('audio:chunk', chunk),
  log: (line) => ipcRenderer.send('log', line),
  warmMeaning: () => ipcRenderer.invoke('meaning:warm'),
  meaningStatus: () => ipcRenderer.invoke('meaning:status'),
  embed: (texts) => ipcRenderer.invoke('meaning:embed', texts),
  onMeaningStatus: (cb) => on('meaning-status', cb),
  hideWindow: () => ipcRenderer.send('window:hide'),
  minimize: () => ipcRenderer.send('window:minimize'),
  quit: () => ipcRenderer.send('app:quit'),
  onHotkey: (cb) => on('hotkey', cb),
  onTranscript: (cb) => on('transcript', cb),
  onListenStatus: (cb) => on('listen-status', cb),
});
