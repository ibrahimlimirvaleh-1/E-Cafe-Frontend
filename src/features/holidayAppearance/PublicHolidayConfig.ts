import type { HolidayKey } from './HolidayKey'
export type PublicHolidayConfig = { enabled: boolean; presetKey: HolidayKey | null; revision: number | null; freshness: 'current' | 'stale' | 'unavailable' }
