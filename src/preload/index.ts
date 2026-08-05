import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

type SelectedImage = {
  name: string
  dataUrl: string
}

type SelectedAudio = {
  name: string
  dataUrl: string
}

const countdownAPI = {
  selectBackgroundImage: (): Promise<SelectedImage | null> => {
    return ipcRenderer.invoke('background:select-image')
  },

  selectAudioFile: (): Promise<SelectedAudio | null> => {
    return ipcRenderer.invoke('audio:select-file')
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
  // @ts-ignore Trường hợp contextIsolation bị tắt
  window.electron = electronAPI

  // @ts-ignore Trường hợp contextIsolation bị tắt
  window.countdownAPI = countdownAPI
}