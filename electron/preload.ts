import { contextBridge, ipcRenderer } from 'electron'

// --------- Expose some API to the Renderer process ---------
contextBridge.exposeInMainWorld('ipcRenderer', {
  on(...args: Parameters<typeof ipcRenderer.on>) {
    const [channel, listener] = args
    return ipcRenderer.on(channel, (event, ...args) => listener(event, ...args))
  },
  off(...args: Parameters<typeof ipcRenderer.off>) {
    const [channel, ...omit] = args
    return ipcRenderer.off(channel, ...omit)
  },
  send(...args: Parameters<typeof ipcRenderer.send>) {
    const [channel, ...omit] = args
    return ipcRenderer.send(channel, ...omit)
  },
  invoke(...args: Parameters<typeof ipcRenderer.invoke>) {
    const [channel, ...omit] = args
    return ipcRenderer.invoke(channel, ...omit)
  },
})

contextBridge.exposeInMainWorld('electronAPI', {
  openDirectory: () => ipcRenderer.invoke('dialog:openDirectory'),
  openFile: (filters?: { name: string; extensions: string[] }[]) => ipcRenderer.invoke('dialog:openFile', filters),
  saveFile: (options?: { title?: string; defaultPath?: string; filters?: { name: string; extensions: string[] }[] }) => ipcRenderer.invoke('dialog:saveFile', options),
  readFile: (path: string) => ipcRenderer.invoke('fs:readFile', path),
  writeFile: (path: string, content: string) => ipcRenderer.invoke('fs:writeFile', path, content),
  copyFile: (source: string, dest: string) => ipcRenderer.invoke('fs:copyFile', source, dest),
  unlink: (path: string) => ipcRenderer.invoke('fs:unlink', path),
  exists: (path: string) => ipcRenderer.invoke('fs:exists', path),
  readdir: (path: string) => ipcRenderer.invoke('fs:readdir', path),
  mkdir: (path: string) => ipcRenderer.invoke('fs:mkdir', path),
  stat: (path: string) => ipcRenderer.invoke('fs:stat', path),
  pathJoin: (...paths: string[]) => ipcRenderer.invoke('path:join', ...paths),
  pathDirname: (path: string) => ipcRenderer.invoke('path:dirname', path),
  initGit: (path: string) => ipcRenderer.invoke('git:init', path),
  exportPdfFromHtml: (payload: { html: string; outputPath: string }) => ipcRenderer.invoke('export:pdfFromHtml', payload),
})

