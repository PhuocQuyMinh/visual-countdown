import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

type SelectedFile = {
  name: string
  dataUrl: string
}

const countdownAPI = {
  selectBackgroundImage: (): Promise<SelectedFile | null> => {
    return ipcRenderer.invoke('background:select-image')
  },

  selectAudioFile: (): Promise<SelectedFile | null> => {
    return ipcRenderer.invoke('audio:select-file')
  },

  focusPresentation: (): Promise<void> => {
    return ipcRenderer.invoke('window:focus-presentation')
  },

  togglePresentationFullscreen: (): Promise<boolean> => {
    return ipcRenderer.invoke('window:toggle-presentation-fullscreen')
  },

  openSettings: (): Promise<void> => {
    return ipcRenderer.invoke('window:open-settings')
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('countdownAPI', countdownAPI)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore Fallback khi contextIsolation bị tắt
  window.electron = electronAPI

  // @ts-ignore Fallback khi contextIsolation bị tắt
  window.countdownAPI = countdownAPI
}
