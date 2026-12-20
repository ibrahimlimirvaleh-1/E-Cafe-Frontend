import { fetchProtectedBlob, httpClient } from '../../shared/api/httpClient'
import { endpoints } from '../../shared/api/endpoints'
import { isAnnouncementInternalPath } from './announcementInternalPath'
import type { Destination } from './types/Destination'
import type { Announcement } from './types/Announcement'
import type { PendingAnnouncements } from './types/PendingAnnouncements'
import type { AdminAnnouncement } from './types/AdminAnnouncement'
import type { AnnouncementDraft } from './types/AnnouncementDraft'
import type { AnnouncementCapabilities } from './types/AnnouncementCapabilities'
import type { AnnouncementRestaurant } from './types/AnnouncementRestaurant'
import type { AnnouncementImagePolicy } from './types/AnnouncementImagePolicy'
import type { AnnouncementImageSource } from './types/AnnouncementImageSource'

export const destinationRoles = {
  CustomerProfile: [5], CustomerReservations: [5], CustomerOrders: [5], WaiterTables: [4], KitchenOrders: [6],
  Inventory: [1, 2, 3], DashboardReports: [1, 2, 3], AnnouncementAdmin: [1],
  InternalLink: [1, 2, 3, 4, 5, 6],
} as const
const options = { skipAuthRefresh: true, suppressAuthExpiredEvent: true, sessionEffects: 'none' as const }
const positive = (x: unknown): x is number => typeof x === 'number' && Number.isSafeInteger(x) && x > 0
const object = (x: unknown): Record<string, unknown> => { if (!x || typeof x !== 'object' || Array.isArray(x)) throw new Error('Invalid announcement response'); return x as Record<string, unknown> }
const text = (x: unknown): x is string => typeof x === 'string' && x.trim().length > 0
const date = (x: unknown): x is string => typeof x === 'string' && !Number.isNaN(Date.parse(x))
export const isDestination = (x: unknown): x is Destination => typeof x === 'string' && Object.hasOwn(destinationRoles, x)
function roleIds(x: unknown): x is number[] { return Array.isArray(x) && x.length > 0 && x.every(r => positive(r) && r <= 6) && new Set(x).size === x.length }
function linkFields(r: Record<string, unknown>) {
  if (r.destination === 'InternalLink' && (!Object.hasOwn(r, 'restaurantId') || !Object.hasOwn(r, 'targetPath') || r.restaurantId === undefined)) throw new Error('Missing announcement link scope')
  const restaurantId = r.restaurantId ?? null, targetPath = r.targetPath ?? null
  if (!(restaurantId === null || positive(restaurantId)) || (r.destination === 'InternalLink' ? !isAnnouncementInternalPath(targetPath) || targetPath.length > 2048 : restaurantId !== null || targetPath !== null)) throw new Error('Invalid announcement link')
  return { restaurantId: restaurantId as number | null, targetPath: targetPath as string | null }
}
function validItem(x: unknown): Announcement {
  const r = object(x)
  if (!positive(r.id) || !positive(r.version) || !text(r.title) || r.title.length > 120 || !text(r.body) || r.body.length > 600 || /<\/?[a-z][^>]*>/i.test(r.title + r.body) || !isDestination(r.destination) || !date(r.publishedAtUtc)) throw new Error('Invalid announcement item')
  validateLabel(r.buttonLabel); validateImageUrl(r.imageUrl, 'recipient', r.id, r.version)
  return { ...r, ...linkFields(r) } as Announcement
}
export function parsePending(x: unknown): PendingAnnouncements {
  const r = object(x)
  if (!positive(r.roleId) || r.roleId > 6 || !(r.restaurantId === null || positive(r.restaurantId)) || !Array.isArray(r.items) || r.items.length > 3 || typeof r.hasMore !== 'boolean') throw new Error('Invalid pending announcements')
  const items = r.items.map(validItem)
  if (new Set(items.map(item => item.id)).size !== items.length || items.some(item => !(destinationRoles[item.destination] as readonly number[]).includes(r.roleId as number))) throw new Error('Invalid announcement audience')
  return { roleId: r.roleId, restaurantId: r.restaurantId, hasMore: r.hasMore, items }
}
export function parseAdminAnnouncement(x: unknown): AdminAnnouncement {
  const r = object(x)
  if (!positive(r.id) || !positive(r.version) || !isDestination(r.destination) || !roleIds(r.roleIds) || r.roleIds.some(role => !(destinationRoles[r.destination as Destination] as readonly number[]).includes(role)) || !Array.isArray(r.texts) || r.texts.length !== 3 || typeof r.isPublished !== 'boolean' || !date(r.createdAtUtc) || !(r.updatedAtUtc === null || date(r.updatedAtUtc)) || !(r.publishedAtUtc === null || date(r.publishedAtUtc)) || !(r.expiresAtUtc === null || date(r.expiresAtUtc))) throw new Error('Invalid admin announcement')
  const texts = r.texts.map(object)
  if (new Set(texts.map(t => t.language)).size !== 3 || texts.some(t => !['az', 'en', 'ru'].includes(String(t.language)) || typeof t.title !== 'string' || t.title.length > 120 || typeof t.body !== 'string' || t.body.length > 600 || (r.isPublished && (!text(t.title) || !text(t.body))))) throw new Error('Invalid announcement translations')
  texts.forEach(t => validateLabel(t.buttonLabel))
  if (r.imageFileId !== undefined && r.imageFileId !== null && !positive(r.imageFileId)) throw Error('Invalid announcement image')
  validateImageUrl(r.imageUrl, 'admin', r.id as number, r.version as number)
  return { ...r, ...linkFields(r) } as AdminAnnouncement
}
export function parseAnnouncementDraft(x: unknown): AnnouncementDraft {
  const r = object(x)
  const parsed = parseAdminAnnouncement({ ...r, imageUrl: null, id: 1, version: 1, createdAtUtc: '2026-01-01T00:00:00Z', updatedAtUtc: null, publishedAtUtc: null, isPublished: false })
  return { destination: parsed.destination, roleIds: parsed.roleIds, texts: parsed.texts, expiresAtUtc: parsed.expiresAtUtc, restaurantId: parsed.restaurantId, targetPath: parsed.targetPath, ...(Object.hasOwn(r, 'imageFileId') ? { imageFileId: parsed.imageFileId } : {}) }
}
function validateLabel(value: unknown) {
    if (value !== undefined && value !== null && (typeof value !== 'string' || value.length > 120 || /<\s*[/!a-z]|[\u0000-\u001f\u007f-\u009f]/i.test(value))) throw Error('Invalid announcement button label')
}
function validateImageUrl(value: unknown, kind: 'admin' | 'recipient', id: number, version: number) {
  if (value !== undefined && value !== null && value !== `/api/v1/${kind === 'admin' ? 'admin/' : ''}announcements/${id}/image?version=${version}`) throw Error('Invalid scoped announcement image URL')
}
async function request(path: string, signal?: AbortSignal, body?: unknown, method = 'GET') {
  const result = await httpClient<unknown>(path, { ...options, signal, method, cache: 'no-store', ...(body !== undefined ? { body: JSON.stringify(body) } : {}) })
  if (result.success === false) throw new Error('Announcement request rejected')
  return result
}
export const announcementApi = {
  pending: async (signal: AbortSignal) => parsePending((await request('/announcements/pending', signal)).data),
  acknowledge: async (id: number, version: number, signal: AbortSignal) => {
    if (!positive(id) || !positive(version)) throw new Error('Invalid receipt')
    if ((await request(`/announcements/${id}/acknowledge`, signal, { version }, 'POST')).statusCode !== 204) throw new Error('Unknown receipt result')
  },
  list: async (beforeId?: number, signal?: AbortSignal) => {
    const r = object((await request(`/admin/announcements${beforeId ? `?beforeId=${beforeId}` : ''}`, signal)).data)
    if (!Array.isArray(r.items) || typeof r.hasMore !== 'boolean' || !(r.nextBeforeId === null || positive(r.nextBeforeId))) throw new Error('Invalid announcement page')
    const items = r.items.map(parseAdminAnnouncement)
    if (new Set(items.map(item => item.id)).size !== items.length || (r.hasMore && (!positive(r.nextBeforeId) || (beforeId && r.nextBeforeId >= beforeId)))) throw new Error('Invalid announcement cursor')
    return { items, hasMore: r.hasMore, nextBeforeId: r.nextBeforeId as number | null }
  },
  capabilities: async (signal?: AbortSignal): Promise<AnnouncementCapabilities> => {
    const r = object((await request('/admin/announcements/capabilities', signal)).data)
    if (!roleIds(r.roleIds) || !positive(r.maximumTargetPathLength) || r.maximumTargetPathLength > 2048 || r.maximumTitleLength !== 120 || r.maximumBodyLength !== 600) throw new Error('Invalid announcement capabilities')
    if (r.maximumButtonLabelLength !== undefined && r.maximumButtonLabelLength !== 120) throw Error('Invalid announcement label limit')
    if (r.image !== undefined && r.image !== null) {
      const image = object(r.image)
      if (!positive(image.fileTypeId) || !positive(image.maximumBytes) || !Array.isArray(image.extensions) || !image.extensions.length || image.extensions.some(x => typeof x !== 'string' || !/^\.?jpe?g$|^\.?png$|^\.?webp$|^\.?avif$/i.test(x)) || !Array.isArray(image.contentTypes) || !image.contentTypes.length || image.contentTypes.some(x => !['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(String(x)))) throw Error('Invalid announcement image policy')
    }
    return r as AnnouncementCapabilities
  },
  restaurants: async (search: string, afterId?: number, signal?: AbortSignal) => {
    if (search.trim().length > 120 || afterId !== undefined && !positive(afterId)) throw new Error('Invalid restaurant query')
    const params = new URLSearchParams(); if (search.trim()) params.set('search', search.trim()); if (afterId !== undefined) params.set('afterId', String(afterId))
    const r = object((await request('/admin/announcements/restaurants' + (params.size ? '?' + params : ''), signal)).data)
    if (!Array.isArray(r.items) || r.items.length > 30 || typeof r.hasMore !== 'boolean') throw new Error('Invalid restaurant page')
    let previous = afterId ?? 0
    const items = r.items.map(value => { const row = object(value); if (!positive(row.id) || row.id <= previous || !text(row.name)) throw new Error('Invalid restaurant option'); previous = row.id; return row as AnnouncementRestaurant })
    if (r.hasMore ? !items.length || r.nextAfterId !== previous : r.nextAfterId !== null) throw new Error('Invalid restaurant cursor')
    return { items, hasMore: r.hasMore, nextAfterId: r.nextAfterId as number | null }
  },
  restaurant: async (id: number, signal?: AbortSignal) => {
    if (!positive(id)) throw new Error('Invalid restaurant ID')
    const r = object((await request(`/admin/announcements/restaurants/${id}`, signal)).data)
    if (r.id !== id || !text(r.name)) throw new Error('Invalid selected restaurant')
    return r as AnnouncementRestaurant
  },
  destinations: async (signal?: AbortSignal) => {
    const data = (await request('/admin/announcements/destinations', signal)).data
    if (!Array.isArray(data)) throw new Error('Invalid destinations')
    const rows = data.map(object)
    if (new Set(rows.map(r => r.key)).size !== rows.length || rows.some(r => !isDestination(r.key) || !roleIds(r.roleIds) || r.roleIds.some(role => !(destinationRoles[r.key as Destination] as readonly number[]).includes(role)))) throw new Error('Invalid destination capabilities')
    return rows as { key: Destination; roleIds: number[] }[]
  },
  save: async (draft: AnnouncementDraft, existing?: AdminAnnouncement, signal?: AbortSignal) => {
    const body = parseAnnouncementDraft(draft)
    const saved = parseAdminAnnouncement((await request(existing ? `/admin/announcements/${existing.id}` : '/admin/announcements', signal, { ...body, ...(existing ? { expectedVersion: existing.version } : {}) }, existing ? 'PUT' : 'POST')).data)
    if (existing && saved.id !== existing.id) throw Error('Unconfirmed announcement target')
    if (Object.hasOwn(body, 'imageFileId') && saved.imageFileId !== body.imageFileId && !(body.imageFileId === null && saved.imageFileId === undefined && existing?.imageFileId === undefined)) throw Error('Unconfirmed announcement image')
    for (const text of body.texts) {
      if (!Object.hasOwn(text, 'buttonLabel')) continue
      const actual = saved.texts.find(item => item.language === text.language)?.buttonLabel
      const prior = existing?.texts.find(item => item.language === text.language)?.buttonLabel
      if (actual !== text.buttonLabel && !(text.buttonLabel === null && actual === undefined && prior === undefined)) throw Error('Unconfirmed announcement label')
    }
    return saved
  },
  publish: async (item: AdminAnnouncement, published: boolean, signal?: AbortSignal) => parseAdminAnnouncement((await request(`/admin/announcements/${item.id}/${published ? 'publish' : 'unpublish'}`, signal, { expectedVersion: item.version }, 'POST')).data),
  image: (source: AnnouncementImageSource, signal: AbortSignal) => {
    if (!positive(source.id) || source.kind !== 'temporary' && !positive(source.version)) throw Error('Invalid image target')
    const path = source.kind === 'temporary' ? `/files/${source.id}/view` : `/${source.kind === 'admin' ? 'admin/' : ''}announcements/${source.id}/image?version=${source.version}`
    return fetchProtectedBlob(path, { ...options, signal, cache: 'no-store' })
  },
  upload: async (file: File, policy: AnnouncementImagePolicy, signal: AbortSignal) => {
    const extension = file.name.split('.').at(-1)?.toLowerCase()
    if (!file.size || file.size > policy.maximumBytes || !policy.contentTypes.includes(file.type) || !policy.extensions.some(value => value.replace(/^\./, '').toLowerCase() === extension)) throw Error('Invalid announcement image file')
    const body = new FormData(); body.set('File', file); body.set('FileTypeId', String(policy.fileTypeId))
    const result = object((await httpClient<unknown>(endpoints.files.upload, { ...options, signal, method: 'POST', body })).data)
    if (!positive(result.id)) throw Error('Unconfirmed announcement upload')
    return result.id
  },
}

export function announcementTarget(destination: Destination, roleId: number, restaurantId: number | null, targetPath: string | null = null) {
  if (!(destinationRoles[destination] as readonly number[]).includes(roleId)) return ''
  if (destination === 'InternalLink') return isAnnouncementInternalPath(targetPath) && targetPath.length <= 2048 ? targetPath : ''
  const scope = restaurantId ? `?restaurantId=${restaurantId}` : ''
  switch (destination) {
    case 'CustomerProfile': return '/account'
    case 'CustomerReservations': return '/reservations'
    case 'CustomerOrders': return '/orders'
    case 'WaiterTables': return `/waiter?view=tables${restaurantId ? `&restaurantId=${restaurantId}` : ''}`
    case 'KitchenOrders': return `/kitchen${scope}`
    case 'Inventory': return `/admin/inventory${scope}`
    case 'DashboardReports': return `/admin?view=reports${restaurantId ? `&restaurantId=${restaurantId}` : ''}`
    case 'AnnouncementAdmin': return '/admin/announcements'
  }
}
