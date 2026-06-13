import { ElectronAPI } from '@electron-toolkit/preload'
import type { MailManagerApi } from './index'

declare global {
  interface Window {
    electron: ElectronAPI
    api: MailManagerApi
  }
}
