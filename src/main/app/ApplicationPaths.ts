import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'

export interface ApplicationPaths {
  applicationDataRoot: string
  dataRoot: string
  logsRoot: string
  legacyRoot: string
  modelsRoot: string
  runtimeRoot: string
  sessionRoot: string
}

export const configureApplicationPaths = (): ApplicationPaths => {
  const applicationDataRoot = join(app.getPath('appData'), 'Transcript')
  const legacyRoot = join(app.getPath('appData'), ['transcript', 'desktop'].join('-'))
  const dataRoot = join(applicationDataRoot, 'Data')
  const logsRoot = join(applicationDataRoot, 'Logs')
  const modelsRoot = join(dataRoot, 'Models')
  const runtimeRoot = join(applicationDataRoot, 'Runtime')
  const sessionRoot = join(runtimeRoot, 'Session')

  for (const directory of [
    applicationDataRoot,
    dataRoot,
    logsRoot,
    modelsRoot,
    runtimeRoot,
    sessionRoot,
  ]) {
    mkdirSync(directory, { recursive: true })
  }

  app.setPath('userData', runtimeRoot)
  app.setPath('sessionData', sessionRoot)
  app.setAppLogsPath(logsRoot)

  return {
    applicationDataRoot,
    dataRoot,
    logsRoot,
    legacyRoot,
    modelsRoot,
    runtimeRoot,
    sessionRoot,
  }
}
