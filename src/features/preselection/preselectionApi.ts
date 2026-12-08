import { endpoints } from '../../shared/api/endpoints'
import { httpClient } from '../../shared/api/httpClient'
import { i18n } from '../../shared/i18n/i18n'
import type { PreselectionAvailability } from './types/PreselectionAvailability'
import type { PreselectionSetting } from './types/PreselectionSetting'

const invalid = (): never => { throw new Error(i18n.t('ui.preselection.invalidResponse')) }
const object = (v: unknown): Record<string, unknown> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : invalid()
const flag = (v: unknown) => typeof v === 'boolean' ? v : invalid()
const identity = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v > 0 && v <= 2147483647 ? v : invalid()
const version = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : invalid()
export function parsePreselectionAvailability(value: unknown, restaurantId: number, isPublic = true): PreselectionAvailability {
  const r = object(value)
  if (identity(r.restaurantId) !== restaurantId || r.unavailableReasonCode !== null && typeof r.unavailableReasonCode !== 'string') return invalid()
  const result = { restaurantId, enabled: flag(r.enabled), ready: flag(r.ready), canCreateSelection: flag(r.canCreateSelection), existingSelectionSupported: flag(r.existingSelectionSupported), unavailableReasonCode: r.unavailableReasonCode as string | null }
  if (isPublic && result.enabled && !result.ready || result.canCreateSelection && (!result.enabled || !result.ready)) return invalid()
  return result
}
export function parsePreselectionSetting(value: unknown, restaurantId: number): PreselectionSetting {
  const r = object(value), availability = parsePreselectionAvailability(r, restaurantId, false)
  if (!Array.isArray(r.blockers) || r.blockers.some(v => typeof v !== 'string') || new Set(r.blockers).size !== r.blockers.length) return invalid()
  const canEnable = flag(r.canEnable)
  if (canEnable && (!availability.ready || r.blockers.length > 0)) return invalid()
  return { ...availability, version: version(r.version), canEnable, blockers: r.blockers as string[] }
}
async function request(path: string, init: Parameters<typeof httpClient>[1]) {
  init?.signal?.throwIfAborted()
  try { const result = await httpClient<unknown>(path, init); init?.signal?.throwIfAborted(); return result.data }
  catch (caught) { init?.signal?.throwIfAborted(); throw caught }
}
const options = (signal?: AbortSignal) => ({ signal, cache: 'no-store' as const, sessionEffects: 'none' as const })
export const preselectionApi = {
  manager: async (rid: number, signal?: AbortSignal) => parsePreselectionSetting(await request(endpoints.preselection.manager(identity(rid)), options(signal)), rid),
  availability: async (rid: number, signal?: AbortSignal) => parsePreselectionAvailability(await request(endpoints.preselection.availability(identity(rid)), options(signal)), rid),
  update: async (rid: number, enabled: boolean, expectedVersion: number, signal?: AbortSignal) => {
    const result = parsePreselectionSetting(await request(endpoints.preselection.manager(identity(rid)), { ...options(signal), method: 'PUT', skipAuthRefresh: true, body: JSON.stringify({ enabled: flag(enabled), expectedVersion: version(expectedVersion) }) }), rid)
    return result.enabled === enabled && result.version >= expectedVersion ? result : invalid()
  },
}
