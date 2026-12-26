import type { RestaurantReportDay } from './types/RestaurantReportDay'

export function parseRestaurantReportDay(value: Record<string, unknown>): RestaurantReportDay | undefined {
  const { reportDayStartHour: hour, reportDayVersion: version } = value
  if (hour === undefined && version === undefined) return undefined
  if (typeof hour !== 'number' || !Number.isInteger(hour) || hour < 0 || hour > 12 || typeof version !== 'string' || !/^[1-9]\d*$/.test(version) || BigInt(version) > 9223372036854775807n) throw Error('Invalid restaurant report-day setting')
  return { reportDayStartHour: hour, reportDayVersion: version }
}
