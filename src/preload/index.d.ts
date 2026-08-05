import type { ElectronAPI } from '@electron-toolkit/preload'

type SelectedFile = {
  name: string
  dataUrl: string
}

type CountdownAPI = {
  selectBackgroundImage: () => Promise<SelectedFile | null>
  selectAudioFile: () => Promise<SelectedFile | null>
  focusPresentation: () => Promise<void>
  togglePresentationFullscreen: () => Promise<boolean>
  openSettings: () => Promise<void>
}

declare global {
  interface Window {
    electron: ElectronAPI
    countdownAPI: CountdownAPI
  }
}
