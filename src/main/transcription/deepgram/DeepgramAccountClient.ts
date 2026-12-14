import type { ApiBalance } from '@shared/types'
import { z } from 'zod'
import { httpFetch } from '../../net/HttpClient'

const projectsSchema = z.object({
  projects: z.array(z.object({ project_id: z.string().min(1) })),
})

const balancesSchema = z.object({
  balances: z.array(
    z.object({
      amount: z.number().finite(),
      units: z.string().trim().min(1).max(24),
    }),
  ),
})

const REQUEST_TIMEOUT_MS = 10_000
const BALANCE_TIMEOUT_MS = 4_000

export class DeepgramAccountClient {
  public async verifyAndGetBalance(apiKey: string): Promise<ApiBalance[]> {
    const projectIds = await this.fetchProjectIds(apiKey)
    return this.fetchBalances(apiKey, projectIds)
  }

  public async getBalance(apiKey: string): Promise<ApiBalance[]> {
    try {
      const projectIds = await this.fetchProjectIds(apiKey)
      return await this.fetchBalances(apiKey, projectIds)
    } catch {
      return []
    }
  }

  private async fetchProjectIds(apiKey: string): Promise<string[]> {
    const response = await httpFetch('https://api.deepgram.com/v1/projects', {
      headers: { Authorization: `Token ${apiKey}` },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!response.ok) throw new Error('Deepgram rejected the API key.')
    const payload = projectsSchema.parse(await response.json())
    return payload.projects.map((project) => project.project_id)
  }

  private async fetchBalances(apiKey: string, projectIds: string[]): Promise<ApiBalance[]> {
    const responses = await Promise.all(
      projectIds.map(async (projectId): Promise<ApiBalance[]> => {
        try {
          const response = await httpFetch(
            `https://api.deepgram.com/v1/projects/${encodeURIComponent(projectId)}/balances`,
            {
              headers: { Authorization: `Token ${apiKey}` },
              signal: AbortSignal.timeout(BALANCE_TIMEOUT_MS),
            },
          )
          if (!response.ok) return []
          return balancesSchema.parse(await response.json()).balances
        } catch {
          return []
        }
      }),
    )
    const totals = new Map<string, number>()
    for (const balance of responses.flat()) {
      const units = balance.units.toUpperCase()
      totals.set(units, (totals.get(units) ?? 0) + balance.amount)
    }
    return [...totals.entries()].map(([units, amount]) => ({ amount, units }))
  }
}
