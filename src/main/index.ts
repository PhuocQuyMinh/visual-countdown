import {
  app,
  shell,
  BrowserWindow,
  dialog,
  ipcMain
} from 'electron'

import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'

import { readFile } from 'node:fs/promises'

import { extname, join } from 'node:path'

type SelectedImage = {
  name: string
  dataUrl: string
}

function getImageMimeType(filePath: string): string {
  const extension = extname(filePath).toLowerCase()

  const mimeTypes: Record<string, string> = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.bmp': 'image/bmp'
  }

  return mimeTypes[extension] ?? 'application/octet-stream'
}

type SelectedAudio = {
  name: string
  dataUrl: string
}

function getAudioMimeType(filePath: string): string {
  const extension = extname(filePath).toLowerCase()

  const mimeTypes: Record<string, string> = {
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.ogg': 'audio/ogg',
    '.m4a': 'audio/mp4',
    '.aac': 'audio/aac'
  }

  return mimeTypes[extension] ?? 'application/octet-stream'
}

function registerIpcHandlers(): void {
  ipcMain.removeHandler('background:select-image')
  
  ipcMain.handle(
    'background:select-image',
    async (): Promise<SelectedImage | null> => {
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

      const filePath = result.filePaths[0]
      const buffer = await readFile(filePath)
      const mimeType = getImageMimeType(filePath)
      const dataUrl = `data:${mimeType};base64,${buffer.toString('base64')}`

      return {
        name: filePath.split(/[\\/]/).pop() ?? 'background',
        dataUrl
      }
    }
  )

  ipcMain.removeHandler('audio:select-file')

ipcMain.handle(
  'audio:select-file',
  async (): Promise<SelectedAudio | null> => {
    const result = await dialog.showOpenDialog({
      title: 'Chọn file âm thanh tick-tock',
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

    const filePath = result.filePaths[0]
    const buffer = await readFile(filePath)
    const mimeType = getAudioMimeType(filePath)

    return {
      name: filePath.split(/[\\/]/).pop() ?? 'tick-sound',
      dataUrl: `data:${mimeType};base64,${buffer.toString('base64')}`
    }
  }
)
}

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    minWidth: 1000,
    minHeight: 650,
    title: 'Visual Countdown',
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  registerIpcHandlers()

  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // IPC test
  ipcMain.on('ping', () => console.log('pong'))

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
