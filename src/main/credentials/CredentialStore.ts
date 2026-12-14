import { readFile, unlink, writeFile } from 'node:fs/promises'
import {
  getTranscriptionProviderEnvVar,
  type RemoteTranscriptionProvider,
  TRANSCRIPTION_PROVIDER_ENV_VARS,
} from '@shared/transcription'

const ENV_MANAGED_ERROR = 'This API key is managed by an environment variable.'

interface CredentialDocument {
  deepgramApiKey: string
  openRouterApiKey: string
}

const EMPTY_CREDENTIALS: CredentialDocument = {
  deepgramApiKey: '',
  openRouterApiKey: '',
}

export class CredentialStore {
  public constructor(
    private readonly filePath: string,
    private readonly env: NodeJS.ProcessEnv = process.env,
  ) {}

  public getEnvironmentApiKey(provider: RemoteTranscriptionProvider): string | null {
    return this.readEnv(getTranscriptionProviderEnvVar(provider))
  }

  public getEnvironmentApiKeys(): Record<string, string> {
    const keys: Record<string, string> = {}
    for (const name of Object.values(TRANSCRIPTION_PROVIDER_ENV_VARS)) {
      const value = this.readEnv(name)
      if (value) keys[name] = value
    }
    return keys
  }

  public async hasApiKey(provider: RemoteTranscriptionProvider): Promise<boolean> {
    return Boolean(await this.getApiKey(provider))
  }

  public async getApiKey(provider: RemoteTranscriptionProvider): Promise<string | null> {
    const environmentKey = this.getEnvironmentApiKey(provider)
    if (environmentKey) return environmentKey
    const credentials = await this.readCredentials()
    return (
      (provider === 'deepgram' ? credentials.deepgramApiKey : credentials.openRouterApiKey) || null
    )
  }

  public async saveApiKey(provider: RemoteTranscriptionProvider, apiKey: string): Promise<void> {
    if (this.getEnvironmentApiKey(provider)) throw new Error(ENV_MANAGED_ERROR)
    const credentials = await this.readCredentials()
    if (provider === 'deepgram') credentials.deepgramApiKey = apiKey.trim()
    else credentials.openRouterApiKey = apiKey.trim()
    await this.writeCredentials(credentials)
  }

  public async deleteApiKey(provider: RemoteTranscriptionProvider): Promise<void> {
    if (this.getEnvironmentApiKey(provider)) throw new Error(ENV_MANAGED_ERROR)
    const credentials = await this.readCredentials()
    if (provider === 'deepgram') credentials.deepgramApiKey = ''
    else credentials.openRouterApiKey = ''
    await this.writeOrRemoveCredentials(credentials)
  }

  private readEnv(name: string): string | null {
    const value = this.env[name]?.trim()
    return value ? value : null
  }

  private async readCredentials(): Promise<CredentialDocument> {
    try {
      const parsed: unknown = JSON.parse(await readFile(this.filePath, 'utf8'))
      if (!parsed || typeof parsed !== 'object') return structuredClone(EMPTY_CREDENTIALS)
      const candidate = parsed as Record<string, unknown>
      return {
        deepgramApiKey:
          typeof candidate.deepgramApiKey === 'string' ? candidate.deepgramApiKey.trim() : '',
        openRouterApiKey:
          typeof candidate.openRouterApiKey === 'string' ? candidate.openRouterApiKey.trim() : '',
      }
    } catch {
      return structuredClone(EMPTY_CREDENTIALS)
    }
  }

  private async writeCredentials(credentials: CredentialDocument): Promise<void> {
    await writeFile(this.filePath, `${JSON.stringify(credentials, null, 2)}\n`, {
      encoding: 'utf8',
      mode: 0o600,
    })
  }

  private async writeOrRemoveCredentials(credentials: CredentialDocument): Promise<void> {
    if (credentials.deepgramApiKey || credentials.openRouterApiKey) {
      await this.writeCredentials(credentials)
      return
    }
    try {
      await unlink(this.filePath)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }
}
