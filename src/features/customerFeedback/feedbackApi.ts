import { fetchProtectedBlob, httpClient } from '../../shared/api/httpClient'
import { endpoints } from '../../shared/api/endpoints'
import { feedbackRoot } from './feedbackRoutes'
import { validFeedbackImage } from './feedbackImagePolicy'
import { date, nonempty, nonnegative, object, positive, requireFeedback as check, uuid } from './feedbackValidation'
import type { FeedbackScope } from './types/FeedbackScope'
import type { FeedbackCapabilities } from './types/FeedbackCapabilities'
import type { FeedbackThreadSummary } from './types/FeedbackThreadSummary'
import type { FeedbackThread } from './types/FeedbackThread'
import type { FeedbackEntry } from './types/FeedbackEntry'
import type { FeedbackReceipt } from './types/FeedbackReceipt'
import type { FeedbackIntent } from './types/FeedbackIntent'
import type { FeedbackPage } from './types/FeedbackPage'
import type { FeedbackImagePolicy } from './types/FeedbackImagePolicy'
import type { FeedbackRestaurant } from './types/FeedbackRestaurant'
import type { FeedbackRecord } from './types/FeedbackRecord'
import type { FeedbackStatus } from './types/FeedbackStatus'

const options = { skipAuthRefresh: true, suppressAuthExpiredEvent: true, sessionEffects: 'none' as const, cache: 'no-store' as const }
async function request(scope: FeedbackScope, suffix: string, signal: AbortSignal, body?: unknown) {
  check(scope.current())
  const result = await httpClient<unknown>(feedbackRoot(scope) + suffix, { ...options, signal, ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }) })
  check(scope.current() && !signal.aborted && result.success && (body === undefined || result.statusCode === 200 || result.statusCode === 204))
  return result
}
function scopedRow(row: Record<string, unknown>, scope: FeedbackScope) {
  check(positive(row.id) && ['restaurant', 'support'].includes(String(row.destination)) && ['new', 'active', 'resolved'].includes(String(row.status)))
  check(row.destination === 'restaurant' ? positive(row.restaurantId) && (row.restaurantName === null || nonempty(row.restaurantName)) : row.restaurantId === null && row.restaurantName === null)
  check(positive(row.version) && positive(row.lastSequence) && nonnegative(row.unreadCount) && date(row.updatedAtUtc))
  if (scope.audience === 'support') check(row.destination === 'support')
  if (scope.audience === 'manager' || scope.audience === 'oversight') check(row.destination === 'restaurant' && (scope.restaurantId === null || row.restaurantId === scope.restaurantId))
  if (scope.audience === 'oversight') check(row.unreadCount === 0)
}
export function parseFeedbackSummary(value: unknown, scope: FeedbackScope): FeedbackThreadSummary {
  const row = object(value); scopedRow(row, scope); check(typeof row.preview === 'string')
  return { id: row.id, destination: row.destination, restaurantId: row.restaurantId, restaurantName: row.restaurantName, status: row.status, version: row.version, lastSequence: row.lastSequence, preview: row.preview, updatedAtUtc: row.updatedAtUtc, unreadCount: row.unreadCount } as FeedbackThreadSummary
}
export function parseFeedbackThread(value: unknown, id: number, scope: FeedbackScope): FeedbackThread {
  const row = object(value); scopedRow(row, scope)
  const flags = object(row.capabilities)
  check(row.id === id && date(row.createdAtUtc) && [null, 'reservation', 'order'].includes(row.recordKind as string | null) && (row.recordKind === null ? row.recordId === null : positive(row.recordId)))
  check(['canReply', 'canResolve', 'canReopen', 'canMarkRead'].every(key => typeof flags[key] === 'boolean'))
  check(scope.audience !== 'oversight' || Object.values(flags).every(flag => flag === false))
  check(scope.audience === 'customer' ? !flags.canResolve : !flags.canReopen)
  check(row.status !== 'resolved' || !flags.canReply && !flags.canResolve)
  check(row.status === 'resolved' || !flags.canReopen)
  return { id, destination: row.destination, restaurantId: row.restaurantId, restaurantName: row.restaurantName, status: row.status, version: row.version, lastSequence: row.lastSequence, createdAtUtc: row.createdAtUtc, updatedAtUtc: row.updatedAtUtc, recordKind: row.recordKind, recordId: row.recordId, unreadCount: row.unreadCount,
    capabilities: { canReply: flags.canReply, canResolve: flags.canResolve, canReopen: flags.canReopen, canMarkRead: flags.canMarkRead } } as FeedbackThread
}
export function parseFeedbackReceipt(value: unknown, scope: FeedbackScope, intent: FeedbackIntent): FeedbackReceipt {
  const row = object(value)
  check(uuid(row.requestId) && row.requestId === intent.requestId && row.kind === intent.kind && row.scope === scope.audience && row.scopeRestaurantId === scope.restaurantId)
  check(positive(row.threadId) && (intent.threadId === null || row.threadId === intent.threadId) && positive(row.entryId) && positive(row.version) && date(row.appliedAtUtc))
  return { requestId: row.requestId, kind: row.kind, scope: row.scope, scopeRestaurantId: row.scopeRestaurantId, threadId: row.threadId, entryId: row.entryId, version: row.version, appliedAtUtc: row.appliedAtUtc } as FeedbackReceipt
}
export function parseFeedbackCapabilities(value: unknown, scope: FeedbackScope): FeedbackCapabilities {
  const row = object(value)
  check(row.audience === scope.audience && row.restaurantId === (scope.audience === 'oversight' ? null : scope.restaurantId) && row.canRead === true && typeof row.canCreate === 'boolean' && positive(row.maximumRequestBytes) && positive(row.pageSize))
  check(scope.audience === 'customer' || row.canCreate === false)
  let image: FeedbackImagePolicy | null = null
  if (row.image !== null) {
    const policy = object(row.image)
    check(positive(policy.fileTypeId) && positive(policy.maximumBytes) && Array.isArray(policy.extensions) && policy.extensions.length && policy.extensions.every(ext => typeof ext === 'string' && /^\.?([jJ][pP][eE]?[gG]|[pP][nN][gG]|[wW][eE][bB][pP]|[aA][vV][iI][fF])$/.test(ext)))
    check(Array.isArray(policy.contentTypes) && policy.contentTypes.length && policy.contentTypes.every(type => ['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(String(type))))
    image = { fileTypeId: policy.fileTypeId, maximumBytes: policy.maximumBytes, extensions: policy.extensions, contentTypes: policy.contentTypes } as FeedbackImagePolicy
  }
  return { audience: scope.audience, restaurantId: row.restaurantId as number | null, canCreate: row.canCreate, canRead: true, maximumRequestBytes: row.maximumRequestBytes, pageSize: row.pageSize, image }
}
export const feedbackApi = {
  capabilities: async (scope: FeedbackScope, signal: AbortSignal) => parseFeedbackCapabilities((await request(scope, '/capabilities', signal)).data, scope),
  list: async (scope: FeedbackScope, signal: AbortSignal, filters: { status?: FeedbackStatus; unreadOnly?: boolean; cursor?: string } = {}): Promise<FeedbackPage<FeedbackThreadSummary>> => {
    check(scope.audience !== 'oversight' || !filters.unreadOnly)
    const params = new URLSearchParams()
    if (filters.status) params.set('status', filters.status)
    if (filters.unreadOnly) params.set('unreadOnly', 'true')
    if (filters.cursor) params.set('cursor', filters.cursor)
    if (scope.audience === 'oversight' && scope.restaurantId !== null) params.set('restaurantId', String(scope.restaurantId))
    const row = object((await request(scope, params.size ? '?' + params : '', signal)).data)
    check(Array.isArray(row.items) && typeof row.hasMore === 'boolean' && (row.hasMore ? nonempty(row.nextCursor) && row.nextCursor !== filters.cursor : row.nextCursor === null))
    const items = row.items.map(item => parseFeedbackSummary(item, scope)); check(new Set(items.map(item => item.id)).size === items.length)
    return { items, hasMore: row.hasMore, cursor: row.nextCursor as string | null }
  },
  thread: async (scope: FeedbackScope, id: number, signal: AbortSignal) => { check(positive(id)); return parseFeedbackThread((await request(scope, `/${id}`, signal)).data, id, scope) },
  entries: async (scope: FeedbackScope, id: number, after: number, signal: AbortSignal): Promise<FeedbackPage<FeedbackEntry, number>> => {
    check(positive(id) && nonnegative(after))
    const row = object((await request(scope, `/${id}/entries?afterSequence=${after}`, signal)).data)
    check(Array.isArray(row.items) && typeof row.hasMore === 'boolean')
    let sequence = after
    const items = row.items.map(value => {
      const entry = object(value)
      check(positive(entry.id) && positive(entry.sequence) && entry.sequence > sequence && ['message', 'resolution', 'reopen'].includes(String(entry.kind)) && ['customer', 'manager', 'support'].includes(String(entry.authorKind)) && typeof entry.isMine === 'boolean' && typeof entry.body === 'string' && date(entry.createdAtUtc))
      const expected = `/api/v1${feedbackRoot(scope)}/${id}/entries/${entry.id}/image`
      check(entry.imageUrl === null || entry.imageUrl === expected)
      sequence = entry.sequence
      return { id: entry.id, sequence: entry.sequence, kind: entry.kind, authorKind: entry.authorKind, isMine: entry.isMine, body: entry.body, imageUrl: entry.imageUrl, createdAtUtc: entry.createdAtUtc } as FeedbackEntry
    })
    check(new Set(items.map(item => item.id)).size === items.length && (row.hasMore ? positive(row.nextAfterSequence) && row.nextAfterSequence === sequence && sequence > after : row.nextAfterSequence === null))
    return { items, hasMore: row.hasMore, cursor: row.nextAfterSequence as number | null }
  },
  write: async (scope: FeedbackScope, intent: FeedbackIntent, maximumBytes: number, signal: AbortSignal) => {
    check(scope.audience !== 'oversight' && new TextEncoder().encode(JSON.stringify(intent.body)).byteLength <= maximumBytes)
    const suffix = intent.kind === 'create' ? '' : `/${intent.threadId}/${intent.kind === 'message' ? 'messages' : intent.kind}`
    return parseFeedbackReceipt((await request(scope, suffix, signal, intent.body)).data, scope, intent)
  },
  lookup: async (scope: FeedbackScope, intent: FeedbackIntent, signal: AbortSignal) => { check(scope.audience !== 'oversight'); return parseFeedbackReceipt((await request(scope, `/operations/${intent.requestId}`, signal)).data, scope, intent) },
  markRead: async (scope: FeedbackScope, id: number, upToSequence: number, signal: AbortSignal) => {
    check(scope.audience !== 'oversight' && positive(id) && positive(upToSequence))
    check((await request(scope, `/${id}/read`, signal, { upToSequence })).statusCode === 204)
  },
  image: async (scope: FeedbackScope, threadId: number, entry: FeedbackEntry, signal: AbortSignal) => {
    check(scope.current() && positive(threadId) && entry.imageUrl === `/api/v1${feedbackRoot(scope)}/${threadId}/entries/${entry.id}/image`)
    const blob = await fetchProtectedBlob(entry.imageUrl!, { ...options, signal }); check(scope.current() && !signal.aborted && ['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(blob.type.toLowerCase()))
    return blob
  },
  upload: async (scope: FeedbackScope, file: File, policy: FeedbackImagePolicy, signal: AbortSignal) => {
    check(scope.current() && scope.audience !== 'oversight' && validFeedbackImage(file, policy))
    const form = new FormData(); form.set('File', file); form.set('FileTypeId', String(policy.fileTypeId))
    const result = await httpClient<unknown>(endpoints.files.upload, { ...options, method: 'POST', body: form, signal })
    check(result.success && scope.current() && !signal.aborted)
    const row = object(result.data); check(positive(row.id)); return row.id
  },
  restaurants: async (scope: FeedbackScope, search: string, afterId: number | null, signal: AbortSignal): Promise<FeedbackPage<FeedbackRestaurant, number>> => {
    check(scope.audience === 'customer')
    const params = new URLSearchParams({ search }); if (afterId !== null) { check(positive(afterId)); params.set('afterId', String(afterId)) }
    const row = object((await request(scope, '/restaurants?' + params, signal)).data); check(Array.isArray(row.items) && typeof row.hasMore === 'boolean')
    let previous = afterId ?? 0
    const items = row.items.map(value => { const option = object(value); check(positive(option.id) && option.id > previous && nonempty(option.name)); previous = option.id; return { id: option.id, name: option.name } as FeedbackRestaurant })
    check(row.hasMore ? items.length && row.nextAfterId === previous : row.nextAfterId === null)
    return { items, hasMore: row.hasMore, cursor: row.nextAfterId as number | null }
  },
  records: async (scope: FeedbackScope, kind: 'reservation' | 'order', restaurantId: number | null, beforeId: number | null, signal: AbortSignal): Promise<FeedbackPage<FeedbackRecord, number>> => {
    check(scope.audience === 'customer')
    const params = new URLSearchParams({ kind }); if (restaurantId !== null) { check(positive(restaurantId)); params.set('restaurantId', String(restaurantId)) }; if (beforeId !== null) { check(positive(beforeId)); params.set('beforeId', String(beforeId)) }
    const row = object((await request(scope, '/records?' + params, signal)).data); check(Array.isArray(row.items) && typeof row.hasMore === 'boolean')
    let previous = beforeId ?? Infinity
    const items = row.items.map(value => { const record = object(value); check(record.kind === kind && positive(record.id) && record.id < previous && positive(record.restaurantId) && (restaurantId === null || record.restaurantId === restaurantId) && date(record.createdAtUtc)); previous = record.id; return { kind, id: record.id, restaurantId: record.restaurantId, createdAtUtc: record.createdAtUtc } as FeedbackRecord })
    check(row.hasMore ? items.length && row.nextBeforeId === previous : row.nextBeforeId === null)
    return { items, hasMore: row.hasMore, cursor: row.nextBeforeId as number | null }
  },
}
