import type { ElectronAPI } from '@electron-toolkit/preload'

type SelectedImage = {
  name: string
  dataUrl: string
}

type CountdownAPI = {
  selectBackgroundImage: () => Promise<SelectedImage | null>
  selectAudioFile: () => Promise<SelectedAudio | null>
}

type SelectedAudio = {
  name: string
  dataUrl: string
}

declare global {
  interface Window {
    electron: ElectronAPI
    countdownAPI: CountdownAPI
  }
}