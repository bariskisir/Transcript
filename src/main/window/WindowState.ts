import { SIDEBAR_WIDTH_LIMITS } from '@shared/constants'
import { z } from 'zod'

export interface WindowBounds {
  x: number
  y: number
  width: number
  height: number
}

export interface PersistedSidebarState {
  open: boolean
  width?: number | undefined
}

export interface PersistedWindowState {
  revision: 1
  bounds: WindowBounds
  maximized: boolean
  fullScreen: boolean
  sidebar?: PersistedSidebarState | undefined
  compactMode?: boolean | undefined
}

const boundsSchema = z.object({
  x: z.number().int().min(-100_000).max(100_000),
  y: z.number().int().min(-100_000).max(100_000),
  width: z.number().int().min(1).max(100_000),
  height: z.number().int().min(1).max(100_000),
})

const sidebarSchema = z.object({
  open: z.boolean(),
  width: z.number().int().min(SIDEBAR_WIDTH_LIMITS.min).max(SIDEBAR_WIDTH_LIMITS.max).optional(),
})

const windowStateSchema = z.object({
  revision: z.literal(1),
  bounds: boundsSchema,
  maximized: z.boolean(),
  fullScreen: z.boolean(),
  sidebar: sidebarSchema.optional(),
  compactMode: z.boolean().optional(),
})

export const parsePersistedWindowState = (input: unknown): PersistedWindowState | null => {
  const parsed = windowStateSchema.safeParse(input)
  return parsed.success ? parsed.data : null
}

const intersectionArea = (left: WindowBounds, right: WindowBounds): number => {
  const width = Math.max(
    0,
    Math.min(left.x + left.width, right.x + right.width) - Math.max(left.x, right.x),
  )
  const height = Math.max(
    0,
    Math.min(left.y + left.height, right.y + right.height) - Math.max(left.y, right.y),
  )
  return width * height
}

const clamp = (value: number, minimum: number, maximum: number): number =>
  Math.min(Math.max(value, minimum), maximum)

export const fitWindowBoundsToDisplays = (
  bounds: WindowBounds,
  workAreas: WindowBounds[],
): WindowBounds | null => {
  let bestWorkArea: WindowBounds | null = null
  let bestIntersection = 0
  for (const workArea of workAreas) {
    const area = intersectionArea(bounds, workArea)
    if (area <= bestIntersection) continue
    bestIntersection = area
    bestWorkArea = workArea
  }
  if (!bestWorkArea) return null

  const width = Math.min(bounds.width, bestWorkArea.width)
  const height = Math.min(bounds.height, bestWorkArea.height)
  return {
    x: clamp(bounds.x, bestWorkArea.x, bestWorkArea.x + bestWorkArea.width - width),
    y: clamp(bounds.y, bestWorkArea.y, bestWorkArea.y + bestWorkArea.height - height),
    width,
    height,
  }
}
