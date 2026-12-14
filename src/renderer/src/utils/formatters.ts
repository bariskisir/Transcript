import type { ApiBalance, SessionDocument, SessionSummary, TimeFormat } from '@shared/types'

export const formatDuration = (milliseconds: number): string => {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const parts = [minutes.toString().padStart(2, '0'), seconds.toString().padStart(2, '0')]
  if (hours > 0) parts.unshift(hours.toString().padStart(2, '0'))
  return parts.join(':')
}

export const formatDate = (isoDate: string, timeFormat: TimeFormat): string => {
  const date = new Date(isoDate)
  const day = date.getDate().toString().padStart(2, '0')
  const month = (date.getMonth() + 1).toString().padStart(2, '0')
  const year = String(date.getFullYear()).slice(2)
  const minutes = date.getMinutes().toString().padStart(2, '0')
  const localHours = date.getHours()

  if (timeFormat === '12-hour') {
    const hours = (localHours % 12 || 12).toString().padStart(2, '0')
    const period = localHours >= 12 ? 'PM' : 'AM'
    return `${day}.${month}.${year} ${hours}:${minutes} ${period}`
  }

  return `${day}.${month}.${year} ${localHours.toString().padStart(2, '0')}:${minutes}`
}

export const formatBytes = (bytes: number): string => {
  if (bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const exponent = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
  const scaled = bytes / 1024 ** exponent
  return `${scaled >= 100 || exponent === 0 ? Math.round(scaled) : scaled.toFixed(1)} ${units[exponent]}`
}

export const formatHourlyPrice = (priceUsd: number | null): string => {
  if (priceUsd === null || !Number.isFinite(priceUsd)) return ''
  return `$${priceUsd.toFixed(priceUsd >= 0.1 ? 2 : 3)}/hr`
}

export const formatBalance = (balances: ApiBalance[]): string =>
  balances
    .map((entry) => {
      if (entry.units === 'USD') return `$${entry.amount.toFixed(2)}`
      if (entry.units === 'CNY') return `¥${entry.amount.toFixed(2)}`
      return `${entry.amount.toFixed(2)} ${entry.units}`
    })
    .join(' · ')

export const toSessionSummary = (document: SessionDocument): SessionSummary => ({
  id: document.id,
  title: document.title,
  isDefaultTitle: document.isDefaultTitle,
  language: document.language,
  createdAt: document.createdAt,
  updatedAt: document.updatedAt,
  durationMs: document.durationMs,
  segmentCount: document.segments.length,
  preview: document.segments
    .map((segment) => segment.text)
    .join(' ')
    .slice(0, 140),
})
