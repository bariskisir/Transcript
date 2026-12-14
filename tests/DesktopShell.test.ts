import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { UpdateStateEvent } from '@shared/types'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TelemetryService } from '../src/main/telemetry/TelemetryService'
import { isNewerVersion, selectWindowsInstaller } from '../src/main/updates/GitHubReleaseClient'
import { UpdateService } from '../src/main/updates/UpdateService'
import { isTrustedRendererNavigation } from '../src/main/window/NavigationPolicy'
import {
  fitWindowBoundsToDisplays,
  parsePersistedWindowState,
} from '../src/main/window/WindowState'

const tempDirs: string[] = []

const createTempDir = async (): Promise<string> => {
  const dir = await mkdtemp(join(tmpdir(), 'transcript-shell-'))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) await rm(dir, { recursive: true, force: true })
  }
})

describe('Desktop Shell Services', () => {
  it('validates persisted window bounds and clamps to connected displays', () => {
    const valid = parsePersistedWindowState({
      revision: 1,
      bounds: { x: 100, y: 120, width: 1200, height: 800 },
      maximized: false,
      fullScreen: false,
      sidebar: { open: true, width: 180 },
      compactMode: false,
    })
    expect(valid?.bounds.width).toBe(1200)
    expect(valid?.sidebar?.width).toBe(180)
    expect(parsePersistedWindowState({ revision: 2 })).toBeNull()

    const fitted = fitWindowBoundsToDisplays({ x: 1800, y: 100, width: 1200, height: 800 }, [
      { x: 0, y: 0, width: 1920, height: 1040 },
    ])
    expect(fitted).toEqual({ x: 720, y: 100, width: 1200, height: 800 })

    const offscreen = fitWindowBoundsToDisplays({ x: 5000, y: 5000, width: 800, height: 600 }, [
      { x: 0, y: 0, width: 1920, height: 1040 },
    ])
    expect(offscreen).toBeNull()
  })

  it('enforces trusted renderer navigation allowlist', () => {
    expect(
      isTrustedRendererNavigation(
        'http://localhost:5173/index.html',
        '/app/index.html',
        'http://localhost:5173',
      ),
    ).toBe(true)
    expect(
      isTrustedRendererNavigation(
        'https://evil.example/index.html',
        '/app/index.html',
        'http://localhost:5173',
      ),
    ).toBe(false)
  })

  it('compares release versions and respects unattended update recording guard', async () => {
    expect(isNewerVersion('3.13.1', '3.13.0')).toBe(true)
    expect(isNewerVersion('3.13.0', '3.13.0')).toBe(false)
    expect(isNewerVersion('3.12.9', '3.13.0')).toBe(false)

    const release = {
      version: '3.13.1',
      name: 'Transcript v3.13.1',
      pageUrl: 'https://github.com/bariskisir/transcript/releases/tag/v3.13.1',
      releaseNotes: 'Translation and stability improvements.',
      assets: [
        {
          name: 'transcript-3.13.1-windows-x64-setup.exe',
          downloadUrl:
            'https://github.com/bariskisir/transcript/releases/download/v3.13.1/transcript-3.13.1-windows-x64-setup.exe',
          size: 1234,
        },
      ],
    }
    expect(selectWindowsInstaller(release, 'x64').name).toBe(
      'transcript-3.13.1-windows-x64-setup.exe',
    )

    const launchInstaller = vi.fn().mockResolvedValue(undefined)
    const quit = vi.fn()
    let recordingActive = true
    const events: UpdateStateEvent[] = []
    const updater = new UpdateService(
      { error: vi.fn(), info: vi.fn() },
      {
        getLatestRelease: vi.fn().mockResolvedValue(release),
        downloadInstaller: vi
          .fn()
          .mockResolvedValue({ filePath: 'C:/tmp/setup.exe', sha256: 'abc' }),
      },
      {
        isPackaged: true,
        version: '3.13.0',
        architecture: 'x64',
        platform: 'win32',
        temporaryDirectory: 'C:/tmp',
        quit,
        launchInstaller,
      },
      () => !recordingActive,
    )
    updater.initialize((event) => events.push(event))
    updater.applySettings({ autoUpdate: true, unattendedUpdates: true })

    await updater.checkForUpdates()
    expect(events.at(-1)?.state).toBe('downloaded')
    expect(launchInstaller).not.toHaveBeenCalled()

    recordingActive = false
    await updater.checkForUpdates()
    expect(launchInstaller).toHaveBeenCalledWith('C:/tmp/setup.exe')
    expect(quit).toHaveBeenCalledTimes(1)
  })

  it('persists anonymous telemetry identity and skips requests when opted out', async () => {
    const dir = await createTempDir()
    const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 200 }))
    const telemetry = new TelemetryService(dir, fetcher as unknown as typeof fetch)

    await telemetry.trackStartup({
      appName: 'Transcript',
      enabled: false,
      version: '3.13.0',
      platform: 'win32',
      locale: 'en',
    })
    expect(fetcher).not.toHaveBeenCalled()

    await telemetry.trackStartup({
      appName: 'Transcript',
      enabled: true,
      version: '3.13.0',
      platform: 'win32',
      locale: 'en',
    })
    expect(fetcher).toHaveBeenCalledTimes(1)
    const stored = JSON.parse(await readFile(join(dir, 'telemetry.json'), 'utf8')) as {
      installationId: string
    }
    expect(stored.installationId).toMatch(/^[0-9a-f-]{36}$/i)
  })
})
