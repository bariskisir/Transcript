import { readFileSync } from 'node:fs'
import tls from 'node:tls'

let cachedBundle: string[] | null | undefined
let defaultsPatched = false

const readExtraCaFile = (): string | null => {
  const extraPath = process.env.NODE_EXTRA_CA_CERTS
  if (!extraPath) return null
  try {
    const contents = readFileSync(extraPath, 'utf8').trim()
    return contents.length > 0 ? contents : null
  } catch {
    return null
  }
}

export const getTrustedCaBundle = (): string[] | undefined => {
  if (cachedBundle !== undefined) return cachedBundle ?? undefined
  try {
    const bundle = new Set<string>()
    const tlsWithCerts = tls as typeof tls & {
      getCACertificates?: (type?: string) => string[]
    }
    if (typeof tlsWithCerts.getCACertificates === 'function') {
      for (const kind of ['default', 'system'] as const) {
        try {
          for (const pem of tlsWithCerts.getCACertificates(kind)) {
            const normalized = pem.trim()
            if (normalized.length > 0) bundle.add(normalized)
          }
        } catch {}
      }
    }
    for (const pem of tls.rootCertificates ?? []) {
      const normalized = pem.trim()
      if (normalized.length > 0) bundle.add(normalized)
    }
    const extra = readExtraCaFile()
    if (extra) bundle.add(extra)
    cachedBundle = bundle.size > 0 ? [...bundle] : null
    return cachedBundle ?? undefined
  } catch {
    cachedBundle = null
    return undefined
  }
}

export const ensureNodeTrustsSystemCertificates = (): void => {
  if (defaultsPatched) return
  defaultsPatched = true
  try {
    const tlsWithDefaults = tls as typeof tls & {
      getCACertificates?: (type?: string) => string[]
      setDefaultCACertificates?: (certs: string[]) => void
    }
    if (
      typeof tlsWithDefaults.getCACertificates !== 'function' ||
      typeof tlsWithDefaults.setDefaultCACertificates !== 'function'
    ) {
      return
    }
    const bundle = getTrustedCaBundle()
    if (bundle && bundle.length > 0) tlsWithDefaults.setDefaultCACertificates(bundle)
  } catch {}
}

export const resetTrustedCaBundleCacheForTesting = (): void => {
  cachedBundle = undefined
  defaultsPatched = false
}

export const isCertificateError = (message: string): boolean => {
  const normalized = message.toLowerCase()
  return (
    normalized.includes('certificate') ||
    normalized.includes('self signed') ||
    normalized.includes('self-signed') ||
    normalized.includes('unable to verify') ||
    normalized.includes('unable_to_verify') ||
    normalized.includes('cert')
  )
}

export const withCertificateHint = (message: string): string => {
  if (!isCertificateError(message)) return message
  return (
    `${message} ` +
    '(This usually means an antivirus or corporate proxy is intercepting TLS. ' +
    'Make sure its root CA is installed in the Windows certificate store, then restart the app.)'
  )
}
