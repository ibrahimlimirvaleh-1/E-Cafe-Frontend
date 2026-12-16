import { httpClient } from '../../shared/api/httpClient'
import type { CampaignEmailPreference } from './CampaignEmailPreference'

export function parseCampaignEmailPreference(value: unknown): CampaignEmailPreference {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid campaign email preference')
  const r = value as Record<string, unknown>
  if (typeof r.emailEnabled !== 'boolean' || !Number.isInteger(r.version) || (r.version as number) < 0 || (r.version as number) > 2147483647) throw Error('Invalid campaign email preference')
  return { emailEnabled: r.emailEnabled, version: r.version as number }
}
const options = (signal: AbortSignal) => ({ signal, cache: 'no-store' as const, skipAuthRefresh: true, sessionEffects: 'none' as const })
const preferencePath = '/customers/me/campaign-email-preference'
export const campaignEmailApi = {
  async get(signal: AbortSignal) { return parseCampaignEmailPreference((await httpClient<unknown>(preferencePath, options(signal))).data) },
  async save(previous: CampaignEmailPreference, emailEnabled: boolean, signal: AbortSignal) {
    parseCampaignEmailPreference(previous)
    const result = parseCampaignEmailPreference((await httpClient<unknown>(preferencePath, { ...options(signal), method: 'PUT', body: JSON.stringify({ emailEnabled, expectedVersion: previous.version }) })).data)
    if (result.emailEnabled !== emailEnabled || result.version < previous.version || (emailEnabled !== previous.emailEnabled && result.version === previous.version)) throw Error('Campaign email acknowledgement mismatch')
    return result
  },
  async unsubscribe(token: string, signal: AbortSignal) {
    if (!token || token.length > 2048) throw Error('Invalid campaign email link')
    const result = await httpClient<unknown>('/public/campaign-email/unsubscribe', { ...options(signal), method: 'POST', body: JSON.stringify({ token }) })
    if (result.statusCode !== 204) throw Error('Invalid campaign email acknowledgement')
  },
}
