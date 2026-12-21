import { fetchProtectedBlob, httpClient } from '../../shared/api/httpClient'
import { endpoints } from '../../shared/api/endpoints'
import type { PanoramaScope } from './types/PanoramaScope'
import type { PanoramaItem } from './types/PanoramaItem'
import type { PanoramaContext } from './types/PanoramaContext'
import type { PanoramaIntent } from './types/PanoramaIntent'
import type { PanoramaReceipt } from './types/PanoramaReceipt'
import type { PanoramaUploadPolicy } from './types/PanoramaUploadPolicy'

export const panoramaOptions = { cache: 'no-store' as const, skipAuthRefresh: true, suppressAuthExpiredEvent: true, sessionEffects: 'none' as const }
export function requirePanorama(value: unknown): asserts value { if (!value) throw Error('Invalid panorama response') }
export const panoramaId = (value: unknown): value is number => Number.isInteger(value) && Number(value) > 0 && Number(value) <= 2147483647
export const panoramaVersion = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 2147483647
function row(value: unknown): Record<string, unknown> { requirePanorama(value && typeof value === 'object' && !Array.isArray(value)); return value as Record<string, unknown> }
export function panoramaRoot(scope: PanoramaScope) { requirePanorama(panoramaId(scope.restaurantId)); return `${scope.audience === 'public' ? '' : '/' + scope.audience}/restaurants/${scope.restaurantId}/table-panoramas` }
export function panoramaImagePath(scope: PanoramaScope, tableId: number, version: number) {
  return scope.audience === 'public' ? `/api/v1/restaurants/${scope.restaurantId}/tables/${tableId}/panorama/${version}` : `/api/v1${panoramaRoot(scope)}/${tableId}/${version}/image`
}
function image(value: Record<string, unknown>, scope: PanoramaScope) {
  requirePanorama(panoramaId(value.tableId) && panoramaId(value.version) && panoramaId(value.width) && panoramaId(value.height) && value.width === value.height * 2)
  requirePanorama(value.imageUrl === panoramaImagePath(scope, value.tableId, value.version))
}
export function parsePanoramaItems(value: unknown, scope: PanoramaScope): PanoramaItem[] {
  const data = row(value); requirePanorama(data.restaurantId === scope.restaurantId && Array.isArray(data.items))
  const items = data.items.map(value => { const item = row(value); image(item, scope); return item as PanoramaItem })
  requirePanorama(new Set(items.map(item => item.tableId)).size === items.length); return items
}
export function parsePanoramaContext(value: unknown, scope: PanoramaScope): PanoramaContext {
  const data = row(value)
  requirePanorama(scope.audience !== 'public' && data.restaurantId === scope.restaurantId && typeof data.restaurantName === 'string' && data.restaurantName.trim() && typeof data.enabled === 'boolean' && panoramaId(data.settingVersion) && typeof data.canManage === 'boolean' && Array.isArray(data.tables))
  requirePanorama(scope.audience !== 'manager' || data.canManage === false && data.uploadPolicy === null)
  let uploadPolicy: PanoramaUploadPolicy | null = null
  if (data.uploadPolicy !== null) {
    const p = row(data.uploadPolicy)
    requirePanorama(scope.audience === 'admin' && data.canManage && p.fileTypeId === 9 && panoramaId(p.maxBytes) && panoramaId(p.maxDimension) && typeof p.maxPixels === 'number' && Number.isSafeInteger(p.maxPixels) && p.maxPixels > 0 && p.projection === 'equirectangular')
    requirePanorama(Array.isArray(p.extensions) && p.extensions.length && p.extensions.every(e => typeof e === 'string' && /^\.?(jpeg|jpg|png|webp)$/i.test(e)))
    requirePanorama(Array.isArray(p.mimeTypes) && p.mimeTypes.length && p.mimeTypes.every(t => ['image/jpeg', 'image/png', 'image/webp'].includes(String(t))))
    uploadPolicy = p as PanoramaUploadPolicy
  }
  const tables = data.tables.map(value => {
    const table = row(value)
    requirePanorama(panoramaId(table.tableId) && Number.isInteger(table.tableNo) && (table.name === null || typeof table.name === 'string') && typeof table.isActive === 'boolean' && panoramaVersion(table.version) && typeof table.hasPanorama === 'boolean')
    if (table.hasPanorama) image(table, scope)
    else requirePanorama(table.imageUrl === null && table.width === null && table.height === null)
    return table as PanoramaContext['tables'][number]
  })
  requirePanorama(new Set(tables.map(table => table.tableId)).size === tables.length)
  return { ...data, uploadPolicy, tables } as PanoramaContext
}
export function validPanoramaIntent(value: unknown): value is PanoramaIntent {
  try {
    const i = row(value), keys = ['kind', 'requestId', 'expectedVersion', ...(i.kind === 'setting' ? ['enabled'] : i.kind === 'save' ? ['tableId', 'imageFileId'] : ['tableId'])].sort()
    return JSON.stringify(Object.keys(i).sort()) === JSON.stringify(keys) && typeof i.requestId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(i.requestId) && panoramaVersion(i.expectedVersion) && (i.kind === 'setting' ? typeof i.enabled === 'boolean' : (i.kind === 'delete' || i.kind === 'save' && panoramaId(i.imageFileId)) && panoramaId(i.tableId))
  } catch { return false }
}
export function parsePanoramaReceipt(value: unknown, scope: PanoramaScope, intent: PanoramaIntent): PanoramaReceipt {
  const r = row(value)
  requirePanorama(r.requestId === intent.requestId && r.kind === intent.kind && r.restaurantId === scope.restaurantId && panoramaVersion(r.version) && r.version >= intent.expectedVersion)
  requirePanorama(intent.kind === 'setting' ? r.tableId === null && r.enabled === intent.enabled && r.hasPanorama === null : r.tableId === intent.tableId && r.enabled === null && r.hasPanorama === (intent.kind === 'save'))
  return r as PanoramaReceipt
}
async function get(scope: PanoramaScope, signal: AbortSignal) {
  requirePanorama(scope.current()); const result = await httpClient<unknown>(panoramaRoot(scope), { ...panoramaOptions, signal }); signal.throwIfAborted(); requirePanorama(scope.current() && result.success); return result.data
}
export const panoramaApi = {
  items: async (scope: PanoramaScope, signal: AbortSignal) => parsePanoramaItems(await get(scope, signal), scope),
  context: async (scope: PanoramaScope, signal: AbortSignal) => parsePanoramaContext(await get(scope, signal), scope),
  image: async (scope: PanoramaScope, item: PanoramaItem, signal: AbortSignal) => { requirePanorama(scope.current()); image(item, scope); const blob = await fetchProtectedBlob(item.imageUrl, { ...panoramaOptions, signal }); signal.throwIfAborted(); requirePanorama(scope.current()); return blob },
  operation: async (scope: PanoramaScope, intent: PanoramaIntent, signal: AbortSignal, lookup = false) => {
    requirePanorama(scope.audience === 'admin' && scope.current() && validPanoramaIntent(intent))
    const { kind, ...body } = intent
    const path = panoramaRoot(scope) + (lookup ? `/operations/${intent.requestId}` : kind === 'setting' ? '/setting' : `/${intent.tableId}`)
    if ('tableId' in body) delete (body as Partial<typeof body>).tableId
    const result = await httpClient<unknown>(path, { ...panoramaOptions, signal, ...(lookup ? {} : { method: kind === 'delete' ? 'DELETE' : 'PUT', body: JSON.stringify(body) }) })
    signal.throwIfAborted(); requirePanorama(scope.current() && result.success && result.statusCode === 200)
    return parsePanoramaReceipt(result.data, scope, intent)
  },
  upload: async (scope: PanoramaScope, policy: PanoramaUploadPolicy, file: File, signal: AbortSignal) => {
    requirePanorama(scope.audience === 'admin' && scope.current() && policy.fileTypeId === 9 && file.size > 0 && file.size <= policy.maxBytes && policy.mimeTypes.includes(file.type) && policy.extensions.some(ext => file.name.toLowerCase().endsWith('.' + ext.replace(/^\./, '').toLowerCase())))
    const body = new FormData(); body.append('File', file); body.append('FileTypeId', String(policy.fileTypeId))
    const result = await httpClient<unknown>(endpoints.files.upload, { ...panoramaOptions, signal, method: 'POST', body })
    signal.throwIfAborted(); requirePanorama(scope.current() && result.success); const uploaded = row(result.data); requirePanorama(panoramaId(uploaded.id)); return uploaded.id
  },
}
