import { app, BrowserWindow, ipcMain, dialog } from 'electron'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import fs from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { exec } from 'node:child_process'
import util from 'node:util'

const execAsync = util.promisify(exec)

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const resolvePreloadPath = () => {
  const preloadJs = path.join(__dirname, 'preload.js')
  if (existsSync(preloadJs)) return preloadJs

  const preloadMjs = path.join(__dirname, 'preload.mjs')
  if (existsSync(preloadMjs)) return preloadMjs

  return preloadJs
}

process.env.DIST = path.join(__dirname, '../dist')
process.env.VITE_PUBLIC = app.isPackaged ? process.env.DIST : path.join(process.env.DIST, '../public')

let win: BrowserWindow | null

// 🚧 Use ['ENV_NAME'] avoid vite:define plugin - Vite@2.x
const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']

function createWindow() {
  win = new BrowserWindow({
    icon: path.join(process.env.VITE_PUBLIC, 'electron-vite.svg'),
    webPreferences: {
      preload: resolvePreloadPath(),
    },
  })

  // Test active push message to Renderer-process.
  win.webContents.on('did-finish-load', () => {
    win?.webContents.send('main-process-message', (new Date).toLocaleString())
  })

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL)
  } else {
    // win.loadFile('dist/index.html')
    win.loadFile(path.join(process.env.DIST, 'index.html'))
  }
}

// IPC Handlers
ipcMain.handle('dialog:openDirectory', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    properties: ['openDirectory']
  })
  if (canceled) {
    return null
  } else {
    return filePaths[0]
  }
})

ipcMain.handle('dialog:openFile', async (_event, filters) => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    properties: ['openFile'],
    filters
  })
  if (canceled) {
    return null
  }
  return filePaths[0]
})

ipcMain.handle('dialog:saveFile', async (_event, options) => {
  const { canceled, filePath } = await dialog.showSaveDialog(win ?? undefined, {
    title: options?.title,
    defaultPath: options?.defaultPath,
    filters: options?.filters,
  })
  if (canceled) return null
  return filePath ?? null
})

ipcMain.handle('export:pdfFromHtml', async (_event, payload: { html: string; outputPath: string }) => {
  const { html, outputPath } = payload
  const pdfWin = new BrowserWindow({
    show: false,
    webPreferences: {
      sandbox: true,
    },
  })

  try {
    const dataUrl = `data:text/html;charset=utf-8,${encodeURIComponent(html)}`
    await pdfWin.loadURL(dataUrl)
    const buffer = await pdfWin.webContents.printToPDF({
      printBackground: true,
    })
    await fs.writeFile(outputPath, buffer)
    return true
  } finally {
    pdfWin.destroy()
  }
})

ipcMain.handle('fs:readFile', async (_, filePath) => {
  return await fs.readFile(filePath, 'utf-8')
})

ipcMain.handle('fs:writeFile', async (_, filePath, content) => {
  return await fs.writeFile(filePath, content, 'utf-8')
})

ipcMain.handle('fs:copyFile', async (_event, sourcePath, destPath) => {
  return await fs.copyFile(sourcePath, destPath)
})

ipcMain.handle('fs:unlink', async (_, filePath) => {
  return await fs.unlink(filePath)
})

ipcMain.handle('fs:exists', async (_, filePath) => {
  try {
    await fs.access(filePath)
    return true
  } catch {
    return false
  }
})

ipcMain.handle('fs:readdir', async (_, dirPath) => {
  return await fs.readdir(dirPath)
})

ipcMain.handle('fs:mkdir', async (_, dirPath) => {
  return await fs.mkdir(dirPath, { recursive: true })
})

ipcMain.handle('fs:stat', async (_event, targetPath) => {
  const stat = await fs.stat(targetPath)
  return { isDirectory: stat.isDirectory(), isFile: stat.isFile() }
})

ipcMain.handle('path:join', async (_, ...paths) => {
  return path.join(...paths)
})

ipcMain.handle('path:dirname', async (_, filePath) => {
  return path.dirname(filePath)
})

ipcMain.handle('git:init', async (_, dirPath) => {
  try {
    await execAsync('git init', { cwd: dirPath })
  } catch (error) {
    console.error('Failed to initialize git repository:', error)
    throw error
  }
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('activate', () => {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})

app.whenReady().then(createWindow)
