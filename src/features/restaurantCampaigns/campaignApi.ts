import { fetchProtectedBlob, getApiOrigin, httpClient } from '../../shared/api/httpClient'
import { endpoints } from '../../shared/api/endpoints'
import type { Campaign } from './Campaign'
import type { CampaignPage } from './CampaignPage'
import type { CampaignRequest } from './CampaignRequest'
import { normalizeCampaignTranslations } from './campaignTranslations'

const positive = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0 && v <= 2147483647
const date = (v: unknown): v is string => typeof v === 'string' && /T.*(?:Z|[+-]\d{2}:\d{2})$/.test(v) && Number.isFinite(Date.parse(v))
function object(v: unknown): Record<string, unknown> { if (!v || typeof v !== 'object' || Array.isArray(v)) throw Error('Invalid campaign response'); return v as Record<string, unknown> }
export function campaignPath(rid: number, publicRead = false) {
  if (!positive(rid)) throw Error('Invalid restaurant')
  return `${publicRead ? '/public' : ''}/restaurants/${rid}/campaigns`
}
export function parseCampaign(value: unknown, rid: number, publicRead = false): Campaign {
  const r = object(value)
  if (!positive(r.id) || r.restaurantId !== rid || typeof r.title !== 'string' || !r.title.trim() || r.title.length > 120 || typeof r.body !== 'string' || !r.body.trim() || r.body.length > 600 ||
    (r.publishedAt !== null && !date(r.publishedAt)) || (publicRead && !date(r.publishedAt)) ||
    (!publicRead && (!positive(r.version) || typeof r.isPublished !== 'boolean' || r.isPublished && !date(r.publishedAt) || !date(r.createdAt) || (r.updatedAt !== null && !date(r.updatedAt)) || (r.imageFileId !== null && !positive(r.imageFileId))))) throw Error('Invalid campaign identity/content')
  let imageUrl: string | null = null
  if (r.imageUrl !== null) {
    if (typeof r.imageUrl !== 'string') throw Error('Invalid campaign image')
    const base = getApiOrigin() || window.location.origin
    const url = new URL(r.imageUrl, base)
    if (url.origin !== new URL(base).origin || url.search || url.hash || url.pathname !== `/api/v1${campaignPath(rid, publicRead)}/${r.id}/image`) throw Error('Invalid campaign image scope')
    imageUrl = url.href
  }
  if (!publicRead && !Array.isArray(r.translations)) throw Error('Missing campaign translations')
  const translations = !publicRead ? normalizeCampaignTranslations(r.translations) : undefined
  return { id: r.id, restaurantId: rid, title: r.title, body: r.body, imageUrl, publishedAt: r.publishedAt as string | null,
    ...(!publicRead ? { imageFileId: r.imageFileId as number | null, isPublished: r.isPublished as boolean, version: r.version as number, createdAt: r.createdAt as string, updatedAt: r.updatedAt as string | null, translations } : {}) }
}
export function parseCampaignPage(value: unknown, rid: number, publicRead: boolean, beforeId?: number): CampaignPage {
  const r = object(value)
  if (!Array.isArray(r.items) || r.items.length > 30 || typeof r.hasMore !== 'boolean' || (r.nextBeforeId !== null && !positive(r.nextBeforeId))) throw Error('Invalid campaign page')
  const items = r.items.map(item => parseCampaign(item, rid, publicRead))
  if (items.some((item, i) => (i > 0 && item.id >= items[i - 1].id) || (beforeId !== undefined && item.id >= beforeId)) ||
    (r.hasMore ? !items.length || r.nextBeforeId !== items.at(-1)?.id : r.nextBeforeId !== null)) throw Error('Invalid campaign cursor')
  let limits: CampaignPage['limits']
  if (!publicRead) {
    const l = object(r.limits)
    if (l.titleMaxLength !== 120 || l.bodyMaxLength !== 600 || l.defaultLanguageCode !== 'az' || JSON.stringify(l.translationLanguages) !== JSON.stringify(['az', 'en', 'ru'])) throw Error('Unsupported campaign limits')
    limits = { titleMaxLength: 120, bodyMaxLength: 600, translationLanguages: ['az', 'en', 'ru'], defaultLanguageCode: 'az' }
  }
  return { items, hasMore: r.hasMore, nextBeforeId: r.nextBeforeId as number | null, ...(limits ? { limits } : {}) }
}
const options = (signal?: AbortSignal) => ({ signal, cache: 'no-store' as const, skipAuthRefresh: true, sessionEffects: 'none' as const })
export function parseCampaignRequest(value: unknown): CampaignRequest {
  const r = object(value)
  if (typeof r.requestId !== 'string' || !/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(r.requestId) || typeof r.title !== 'string' || !r.title.trim() || r.title.trim().length > 120 || typeof r.body !== 'string' || !r.body.trim() || r.body.trim().length > 600 || (r.imageFileId !== null && !positive(r.imageFileId))) throw Error('Invalid campaign request')
  const translations = normalizeCampaignTranslations(r.translations)
  return { requestId: r.requestId.toLowerCase(), title: r.title.trim(), body: r.body.trim(), imageFileId: r.imageFileId as number | null, ...(translations !== undefined ? { translations } : {}) }
}
async function read(path: string, signal?: AbortSignal) { return (await httpClient<unknown>(path, options(signal))).data }
async function write(path: string, method: string, body: unknown, signal?: AbortSignal) { return (await httpClient<unknown>(path, { ...options(signal), method, body: JSON.stringify(body) })).data }
export const campaignApi = {
  async list(rid: number, publicRead: boolean, beforeId?: number, signal?: AbortSignal) {
    if (beforeId !== undefined && !positive(beforeId)) throw Error('Invalid campaign cursor')
    return parseCampaignPage(await read(campaignPath(rid, publicRead) + (beforeId ? `?beforeId=${beforeId}` : ''), signal), rid, publicRead, beforeId)
  },
  async detail(rid: number, id: number, signal?: AbortSignal) { if (!positive(id)) throw Error('Invalid campaign'); const result = parseCampaign(await read(`${campaignPath(rid)}/${id}`, signal), rid); if (result.id !== id) throw Error('Campaign result mismatch'); return result },
  async lookup(rid: number, requestId: string, signal?: AbortSignal) { if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(requestId)) throw Error('Invalid campaign request'); return parseCampaign(await read(`${campaignPath(rid)}/by-request/${requestId}`, signal), rid) },
  async create(rid: number, body: CampaignRequest, signal?: AbortSignal) {
    const request = parseCampaignRequest(body), result = parseCampaign(await write(campaignPath(rid), 'POST', request, signal), rid)
    if (request.translations !== undefined && JSON.stringify(result.translations) !== JSON.stringify(request.translations)) throw Error('Campaign translation acknowledgement mismatch')
    return result
  },
  async edit(rid: number, campaign: Campaign, body: Omit<CampaignRequest, 'requestId'>, signal?: AbortSignal) {
    const translations = normalizeCampaignTranslations(body.translations)
    const result = parseCampaign(await write(`${campaignPath(rid)}/${campaign.id}`, 'PUT', { expectedVersion: campaign.version, ...body, ...(translations !== undefined ? { translations } : {}) }, signal), rid)
    if (result.id !== campaign.id || result.title !== body.title.trim() || result.body !== body.body.trim() || result.imageFileId !== body.imageFileId || result.isPublished !== campaign.isPublished || JSON.stringify(result.translations) !== JSON.stringify(translations ?? campaign.translations)) throw Error('Campaign result mismatch')
    return result
  },
  async publish(rid: number, campaign: Campaign, enabled: boolean, signal?: AbortSignal) {
    const result = parseCampaign(await write(`${campaignPath(rid)}/${campaign.id}/${enabled ? 'publish' : 'unpublish'}`, 'POST', { expectedVersion: campaign.version }, signal), rid)
    if (result.id !== campaign.id || result.isPublished !== enabled) throw Error('Campaign result mismatch')
    return result
  },
  async image(rid: number, id: number, signal: AbortSignal) { return fetchProtectedBlob(`${campaignPath(rid)}/${id}/image`, options(signal)) },
  async upload(file: File, signal: AbortSignal) {
    const body = new FormData(); body.set('File', file)
    const r = object((await httpClient<unknown>(endpoints.files.upload, { ...options(signal), method: 'POST', body })).data)
    if (!positive(r.id)) throw Error('Invalid uploaded image')
    return r.id
  },
}
