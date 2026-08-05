import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { electronApp, is, optimizer } from '@electron-toolkit/utils'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import icon from '../../resources/icon.png?asset'

type SelectedFile = {
  name: string
  dataUrl: string
}

let presentationWindow: BrowserWindow | null = null
let settingsWindow: BrowserWindow | null = null

function getMimeType(filePath: string): string {
  const extension = extname(filePath).toLowerCase()

  const mimeTypes: Record<string, string> = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.bmp': 'image/bmp',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.ogg': 'audio/ogg',
    '.m4a': 'audio/mp4',
    '.aac': 'audio/aac'
  }

  return mimeTypes[extension] ?? 'application/octet-stream'
}

async function fileToDataUrl(filePath: string): Promise<SelectedFile> {
  const buffer = await readFile(filePath)
  const mimeType = getMimeType(filePath)

  return {
    name: filePath.split(/[\\/]/).pop() ?? 'selected-file',
    dataUrl: `data:${mimeType};base64,${buffer.toString('base64')}`
  }
}

function registerIpcHandlers(): void {
  ipcMain.removeHandler('background:select-image')
  ipcMain.removeHandler('audio:select-file')
  ipcMain.removeHandler('window:focus-presentation')
  ipcMain.removeHandler('window:toggle-presentation-fullscreen')
  ipcMain.removeHandler('window:open-settings')

  ipcMain.handle(
    'background:select-image',
    async (): Promise<SelectedFile | null> => {
      const result = await dialog.showOpenDialog({
        title: 'Chọn ảnh background',
        properties: ['openFile'],
        filters: [
          {
            name: 'Ảnh',
            extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp']
          }
        ]
      })

      if (result.canceled || result.filePaths.length === 0) {
        return null
      }

      return fileToDataUrl(result.filePaths[0])
    }
  )

  ipcMain.handle(
    'audio:select-file',
    async (): Promise<SelectedFile | null> => {
      const result = await dialog.showOpenDialog({
        title: 'Chọn file âm thanh',
        properties: ['openFile'],
        filters: [
          {
            name: 'Âm thanh',
            extensions: ['mp3', 'wav', 'ogg', 'm4a', 'aac']
          }
        ]
      })

      if (result.canceled || result.filePaths.length === 0) {
        return null
      }

      return fileToDataUrl(result.filePaths[0])
    }
  )

  ipcMain.handle('window:focus-presentation', (): void => {
    presentationWindow?.show()
    presentationWindow?.focus()
  })

  ipcMain.handle('window:open-settings', (): void => {
    if (!settingsWindow) {
      createSettingsWindow()
      return
    }

    settingsWindow.show()
    settingsWindow.restore()
    settingsWindow.focus()
  })

  ipcMain.handle(
    'window:toggle-presentation-fullscreen',
    (): boolean => {
      if (!presentationWindow) {
        return false
      }

      const nextValue = !presentationWindow.isFullScreen()
      presentationWindow.setFullScreen(nextValue)
      presentationWindow.focus()

      return nextValue
    }
  )
}

function loadRendererWindow(
  window: BrowserWindow,
  mode: 'presentation' | 'settings'
): void {
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    const url = new URL(process.env['ELECTRON_RENDERER_URL'])
    url.searchParams.set('mode', mode)
    void window.loadURL(url.toString())
    return
  }

  void window.loadFile(
    join(__dirname, '../renderer/index.html'),
    {
      query: { mode }
    }
  )
}

function createPresentationWindow(): void {
  presentationWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 800,
    minHeight: 450,
    show: false,
    fullscreen: true,
    autoHideMenuBar: true,
    title: 'Visual Countdown - Presentation',
    backgroundColor: '#050812',
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true
    }
  })

  presentationWindow.on('ready-to-show', () => {
    presentationWindow?.show()
  })

  presentationWindow.on('closed', () => {
    presentationWindow = null
  })

  presentationWindow.webContents.setWindowOpenHandler((details) => {
    void shell.openExternal(details.url)
    return { action: 'deny' }
  })

  loadRendererWindow(presentationWindow, 'presentation')
}

function createSettingsWindow(): void {
  settingsWindow = new BrowserWindow({
    width: 460,
    height: 900,
    minWidth: 400,
    minHeight: 650,
    show: false,
    autoHideMenuBar: true,
    title: 'Visual Countdown - Settings',
    backgroundColor: '#090c15',
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true
    }
  })

  settingsWindow.on('ready-to-show', () => {
    settingsWindow?.show()
  })

  settingsWindow.on('closed', () => {
    settingsWindow = null
  })

  loadRendererWindow(settingsWindow, 'settings')
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.visual-countdown.app')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  registerIpcHandlers()
  createPresentationWindow()
  createSettingsWindow()

  app.on('activate', () => {
    if (!presentationWindow) {
      createPresentationWindow()
    }

    if (!settingsWindow) {
      createSettingsWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
