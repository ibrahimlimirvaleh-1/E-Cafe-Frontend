import type { PublicHolidayConfig } from './PublicHolidayConfig'

export const holidayCacheLifetime = 5 * 60_000
let cached: { value: PublicHolidayConfig; acceptedAt: number } | null = null
export const unavailableHoliday: PublicHolidayConfig = { enabled: false, presetKey: null, revision: null, freshness: 'unavailable' }
export function readHolidayCache(now = Date.now()): PublicHolidayConfig {
  return cached && now - cached.acceptedAt < holidayCacheLifetime ? cached.value : unavailableHoliday
}
export function holidayCacheRemaining(now = Date.now()) { return cached ? Math.max(0, cached.acceptedAt + holidayCacheLifetime - now) : 0 }
export function acceptHolidayConfig(value: PublicHolidayConfig, now = Date.now()): PublicHolidayConfig {
  if (value.freshness === 'unavailable') return readHolidayCache(now)
  if (cached && (value.revision! < cached.value.revision! || value.revision === cached.value.revision && (value.enabled !== cached.value.enabled || value.presetKey !== cached.value.presetKey))) return readHolidayCache(now)
  // Only a current server read can renew the last-verified lifetime.
  if (value.freshness === 'current') cached = { value, acceptedAt: now }
  else if (cached && now - cached.acceptedAt < holidayCacheLifetime && value.revision! > cached.value.revision!) cached = { value, acceptedAt: cached.acceptedAt }
  return readHolidayCache(now)
}
