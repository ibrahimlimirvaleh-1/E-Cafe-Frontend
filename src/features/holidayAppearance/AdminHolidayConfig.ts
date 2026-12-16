import type { HolidayKey } from './HolidayKey'
export type AdminHolidayConfig = { enabled: boolean; presetKey: HolidayKey | null; revision: number; updatedAt: string | null; presetKeys: HolidayKey[] }
