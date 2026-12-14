import type { ApiBalance } from '@shared/types'
import { z } from 'zod'
import { httpFetch } from '../../net/HttpClient'

const creditsSchema = z.object({
  data: z.object({
    total_credits: z.number(),
    total_usage: z.number(),
  }),
})

export class OpenRouterAccountClient {
  public async verifyAndGetBalance(apiKey: string): Promise<ApiBalance[]> {
    return [await this.fetchBalance(apiKey)]
  }

  public async getBalance(apiKey: string): Promise<ApiBalance[]> {
    try {
      return [await this.fetchBalance(apiKey)]
    } catch {
      return []
    }
  }

  private async fetchBalance(apiKey: string): Promise<ApiBalance> {
    const response = await httpFetch('https://openrouter.ai/api/v1/credits', {
      headers: { Authorization: `Bearer ${apiKey}` },
    })
    if (!response.ok) throw new Error('OpenRouter rejected the API key.')
    const { data } = creditsSchema.parse(await response.json())
    return { amount: data.total_credits - data.total_usage, units: 'USD' }
  }
}
