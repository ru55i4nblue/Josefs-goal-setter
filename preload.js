const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('goalAPI', {
  toggleFullscreen: () => ipcRenderer.invoke('window:toggle-fullscreen'),
  isFullscreen: () => ipcRenderer.invoke('window:is-fullscreen'),
  onFullscreenChanged: (cb) => ipcRenderer.on('window:fullscreen-changed', (_e, on) => cb(on)),
  setGround: (color) => ipcRenderer.send('window:ground', color),
  setSkeleton: (json) => ipcRenderer.send('window:skeleton', json),
  getVersion: () => ipcRenderer.invoke('app-version'),
  getAutostart: () => ipcRenderer.invoke('get-autostart'),
  setAutostart: (enabled) => ipcRenderer.invoke('set-autostart', enabled),
  // both sticky widgets share these, keyed by id ('all' | 'objective')
  setWidget: (id, open) => ipcRenderer.invoke('widget:set', { id, open }),
  pushWidget: (id, payload) => ipcRenderer.send('widget:push', { id, payload }),
  onWidgetClosed: (cb) => ipcRenderer.on('widget:closed', (_e, info) => cb(info || {})),
  onWidgetToggle: (cb) => ipcRenderer.on('widget:toggle', (_e, payload) => cb(payload)),
  onObjectiveProject: (cb) => ipcRenderer.on('objective:set-project', (_e, info) => cb(info || {})),
  // metric inbox: files another tool drops for the app to ingest
  inboxRead: () => ipcRenderer.invoke('inbox:read'),
  inboxArchive: (file, ok, result) => ipcRenderer.invoke('inbox:archive', { file, ok, result }),
  writeProjects: (json) => ipcRenderer.invoke('projects:write', json)
});
