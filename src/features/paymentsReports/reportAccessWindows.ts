import type { DashboardReportWindow } from '../../shared/api/types/DashboardReportWindow'
import type { ReportAccessOptions } from './types/ReportAccessOptions'

function utcSortKey(value: unknown) {
  if (typeof value !== 'string') return null
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,7}))?(?:Z|\+00:00)$/.exec(value)
  if (!match) return null
  const wholeSecond = new Date(match[1] + 'Z')
  if (!Number.isFinite(wholeSecond.getTime()) || wholeSecond.toISOString().slice(0, 19) !== match[1]) return null
  // Compare sub-millisecond precision without changing the strings sent back to the server.
  return match[1] + (match[2] ?? '').padEnd(7, '0')
}

function reportWindow(value: unknown): DashboardReportWindow | null {
  if (!value || typeof value !== 'object' || !('startUtc' in value) || !('endUtc' in value)
      || typeof value.startUtc !== 'string' || typeof value.endUtc !== 'string') return null
  const start = utcSortKey(value.startUtc), end = utcSortKey(value.endUtc)
  return start && end && start < end ? { startUtc: value.startUtc, endUtc: value.endUtc } : null
}

export function sameReportWindow(left: DashboardReportWindow, right: DashboardReportWindow) {
  const start = utcSortKey(left.startUtc), end = utcSortKey(left.endUtc)
  return Boolean(start && end && start === utcSortKey(right.startUtc) && end === utcSortKey(right.endUtc))
}

export function isReportDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && utcSortKey(value + 'T00:00:00Z') !== null
}

export function parseReportAccess(value: unknown): ReportAccessOptions | null {
  if (!value || typeof value !== 'object' || !('from' in value) || !('to' in value) || !('timeZone' in value)
      || !('dayStartHour' in value) || !('windows' in value)) return null
  const { from, to, timeZone, dayStartHour, windows } = value
  if (!isReportDate(from) || !isReportDate(to) || from > to || typeof timeZone !== 'string' || !timeZone.trim()
      || typeof dayStartHour !== 'number' || !Number.isInteger(dayStartHour) || dayStartHour < 0 || dayStartHour > 12
      || !Array.isArray(windows) || windows.length < 2) return null
  const parsed: DashboardReportWindow[] = []
  let previousEnd = ''
  for (const item of windows) {
    const window = reportWindow(item)
    if (!window || utcSortKey(window.startUtc)! <= previousEnd) return null
    parsed.push(window)
    previousEnd = utcSortKey(window.endUtc)!
  }
  return { from, to, timeZone, dayStartHour, windows: parsed }
}

export function validateEffectiveReportWindow(value: unknown, expected?: DashboardReportWindow) {
  if (value == null && !expected) return
  const window = reportWindow(value)
  if (!window || expected && !sameReportWindow(window, expected)) throw Error('Invalid report access window')
}
