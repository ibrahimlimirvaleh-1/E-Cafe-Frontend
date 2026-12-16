import { parseCampaignRequest } from './campaignApi'
import type { CampaignRequest } from './CampaignRequest'

export function campaignIntentKey(userId: string, sessionId: string, rid: number) {
  if (!userId || !sessionId || !Number.isSafeInteger(rid) || rid < 1) throw Error('Invalid campaign owner')
  return `ecafe.campaignIntent.v1:${userId}:${sessionId}:3:${rid}`
}
export function readCampaignIntent(key: string): CampaignRequest | null {
  const raw = sessionStorage.getItem(key)
  if (raw === null) return null
  if (raw.length > 10000) throw Error('Invalid campaign recovery data')
  return parseCampaignRequest(JSON.parse(raw))
}
export function storeCampaignIntent(key: string, body: CampaignRequest) {
  const request = parseCampaignRequest(body), existing = readCampaignIntent(key)
  if (existing && JSON.stringify(existing) !== JSON.stringify(request)) throw Error('Existing campaign intent must be recovered')
  sessionStorage.setItem(key, JSON.stringify(request))
}
export function clearCampaignIntent(key: string, requestId: string) {
  if (readCampaignIntent(key)?.requestId === requestId) sessionStorage.removeItem(key)
}
