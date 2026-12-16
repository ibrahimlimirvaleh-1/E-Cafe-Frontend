import type { CampaignDiscovery } from '../../entities/CampaignDiscovery'
import { getApiOrigin } from './httpClient'

export function parseCampaignDiscovery(value: unknown, restaurantId: number): CampaignDiscovery {
  const empty: CampaignDiscovery = { activeCount: 0, latest: null }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return empty
  const r = value as Record<string, unknown>
  if (!Number.isSafeInteger(r.activeCount) || (r.activeCount as number) < 0) return empty
  if (r.activeCount === 0) return empty
  if (!r.latest || typeof r.latest !== 'object' || Array.isArray(r.latest)) return empty
  const c = r.latest as Record<string, unknown>
  if (!Number.isInteger(c.id) || (c.id as number) <= 0 || (c.id as number) > 2147483647 || c.restaurantId !== restaurantId ||
    typeof c.title !== 'string' || !c.title.trim() || c.title.length > 120 || typeof c.body !== 'string' || !c.body.trim() || c.body.length > 600 ||
    typeof c.publishedAt !== 'string' || !/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(c.publishedAt) || !Number.isFinite(Date.parse(c.publishedAt))) return empty
  let imageUrl: string | null = null
  if (c.imageUrl !== null) {
    if (typeof c.imageUrl !== 'string') return empty
    try {
      const origin = getApiOrigin() || window.location.origin
      const url = new URL(c.imageUrl, origin)
      if (url.origin !== new URL(origin).origin || url.search || url.hash || url.pathname !== `/api/v1/public/restaurants/${restaurantId}/campaigns/${c.id}/image`) return empty
      imageUrl = url.href
    } catch { return empty }
  }
  return { activeCount: r.activeCount as number, latest: { id: c.id as number, restaurantId, title: c.title, body: c.body, imageUrl, publishedAt: c.publishedAt } }
}
