import { join } from 'node:path'
import { APP_NAME } from '@shared/appInfo'
import { IpcChannel } from '@shared/ipc'
import type { AppSettings, TrayIconPreset } from '@shared/types'
import { app, type BrowserWindow, Menu, nativeImage, Tray } from 'electron'
import type { AppLogger } from '../logging/Logger'

type TraySettings = Pick<AppSettings, 'showTrayIcon' | 'minimizeToTrayOnClose'> & {
  trayIcon?: TrayIconPreset
}

const TRAY_ICON_FILES: Record<TrayIconPreset, string> = {
  default: 'icon.png',
  bluetooth: 'tray-icon-bluetooth.png',
  weather: 'tray-icon-weather.png',
}

export class TrayManager {
  private tray: Tray | null = null
  private settings: Required<TraySettings>
  private activeIconFile: string | null = null
  private quitting = false

  public constructor(
    private readonly window: BrowserWindow,
    settings: TraySettings,
    private readonly logger: AppLogger,
  ) {
    this.settings = {
      showTrayIcon: settings.showTrayIcon,
      minimizeToTrayOnClose: settings.minimizeToTrayOnClose,
      trayIcon: settings.trayIcon ?? 'default',
    }
    this.updateTrayIcon()
  }

  public applySettings(settings: TraySettings): void {
    this.settings = {
      showTrayIcon: settings.showTrayIcon,
      minimizeToTrayOnClose: settings.minimizeToTrayOnClose,
      trayIcon: settings.trayIcon ?? 'default',
    }
    this.updateTrayIcon()
  }

  public shouldMinimizeOnClose(): boolean {
    return !this.quitting && this.settings.minimizeToTrayOnClose && this.tray !== null
  }

  public prepareToQuit(): void {
    this.quitting = true
    this.destroyTrayIcon()
  }

  public dispose(): void {
    this.destroyTrayIcon()
  }

  private updateTrayIcon(): void {
    if (this.quitting || !this.settings.showTrayIcon) {
      this.destroyTrayIcon()
      return
    }
    const iconFile = TRAY_ICON_FILES[this.settings.trayIcon] ?? TRAY_ICON_FILES.default
    if (this.tray && this.activeIconFile === iconFile) return
    this.destroyTrayIcon()

    try {
      const iconPath = app.isPackaged
        ? join(process.resourcesPath, iconFile)
        : join(app.getAppPath(), 'build', iconFile)
      const sourceImage = nativeImage.createFromPath(iconPath)
      if (sourceImage.isEmpty()) throw new Error(`Tray icon could not be read from ${iconPath}.`)
      const trayImage =
        process.platform === 'win32' ? sourceImage : sourceImage.resize({ width: 16, height: 16 })
      const tray = new Tray(trayImage)
      tray.setToolTip(APP_NAME)
      tray.setContextMenu(
        Menu.buildFromTemplate([
          { label: 'Open', click: () => this.showWindow() },
          { label: 'Settings', click: () => this.showSettings() },
          { label: 'Exit', role: 'quit' },
        ]),
      )
      tray.on('click', () => this.showWindow())
      this.tray = tray
      this.activeIconFile = iconFile
    } catch (error) {
      this.logger.error('TrayManager', 'System tray icon could not be created.', error)
      this.tray = null
    }
  }

  private showWindow(): void {
    if (this.window.isDestroyed()) return
    this.window.show()
    if (this.window.isMinimized()) this.window.restore()
    this.window.focus()
  }

  private showSettings(): void {
    this.showWindow()
    if (!this.window.isDestroyed()) {
      this.window.webContents.send(IpcChannel.SettingsOpenRequested)
    }
  }

  private destroyTrayIcon(): void {
    this.tray?.destroy()
    this.tray = null
    this.activeIconFile = null
  }
}
