import { httpClient } from '../../shared/api/httpClient'
import { holidayKeys } from './holidayPresets'
import { withHolidayAdminDeadline } from './withHolidayAdminDeadline'
import { holidayAdminRequestTimeoutMs } from './holidayRequestPolicy'
import type { HolidayKey } from './HolidayKey'
import type { AdminHolidayConfig } from './AdminHolidayConfig'
import type { PublicHolidayConfig } from './PublicHolidayConfig'

const key = (v: unknown): v is HolidayKey => typeof v === 'string' && holidayKeys.includes(v as HolidayKey)
const revision = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 2147483647
function object(v: unknown) { if (!v || typeof v !== 'object' || Array.isArray(v)) throw Error('Invalid holiday response'); return v as Record<string, unknown> }
export function parseAdminHoliday(value: unknown): AdminHolidayConfig {
  const r = object(value)
  if (typeof r.enabled !== 'boolean' || !(r.presetKey === null || key(r.presetKey)) || (r.enabled && !key(r.presetKey)) || !revision(r.revision) ||
    !(r.updatedAt === null || typeof r.updatedAt === 'string' && /T.*(?:Z|[+-]00:00)$/.test(r.updatedAt) && Number.isFinite(Date.parse(r.updatedAt))) || JSON.stringify(r.presetKeys) !== JSON.stringify(holidayKeys)) throw Error('Invalid holiday setting')
  return { enabled: r.enabled, presetKey: r.presetKey as HolidayKey | null, revision: r.revision, updatedAt: r.updatedAt as string | null, presetKeys: [...holidayKeys] }
}
export function parsePublicHoliday(value: unknown): PublicHolidayConfig {
  const r = object(value)
  if (r.freshness === 'unavailable' && r.enabled === false && r.presetKey === null && r.revision === null) return { enabled: false, presetKey: null, revision: null, freshness: 'unavailable' }
  if (!['current', 'stale'].includes(String(r.freshness)) || typeof r.enabled !== 'boolean' || !revision(r.revision) || (r.enabled ? !key(r.presetKey) : r.presetKey !== null)) throw Error('Invalid public holiday setting')
  return { enabled: r.enabled, presetKey: r.presetKey as HolidayKey | null, revision: r.revision, freshness: r.freshness as 'current' | 'stale' }
}
const options = (signal: AbortSignal) => ({ signal, timeoutMs: holidayAdminRequestTimeoutMs, cache: 'no-store' as const, skipAuthRefresh: true, sessionEffects: 'none' as const })
export const holidayApi = {
  async admin(signal: AbortSignal) {
    return withHolidayAdminDeadline(signal, async requestSignal => parseAdminHoliday((await httpClient<unknown>('/platform/appearance/holiday', options(requestSignal))).data))
  },
  async save(previous: AdminHolidayConfig, enabled: boolean, presetKey: HolidayKey | null, signal: AbortSignal) {
    if (typeof enabled !== 'boolean' || !(presetKey === null || key(presetKey)) || (enabled && !key(presetKey))) throw Error('Invalid holiday draft')
    return withHolidayAdminDeadline(signal, async requestSignal => {
      const result = parseAdminHoliday((await httpClient<unknown>('/platform/appearance/holiday', { ...options(requestSignal), method: 'PUT', body: JSON.stringify({ enabled, presetKey, expectedRevision: previous.revision }) })).data)
      if (result.enabled !== enabled || result.presetKey !== presetKey || result.revision < previous.revision || ((previous.enabled !== enabled || previous.presetKey !== presetKey) && result.revision === previous.revision)) throw Error('Holiday acknowledgement mismatch')
      return result
    })
  },
  async public(signal: AbortSignal) { return parsePublicHoliday((await httpClient<unknown>('/public/appearance/holiday', options(signal))).data) },
}
