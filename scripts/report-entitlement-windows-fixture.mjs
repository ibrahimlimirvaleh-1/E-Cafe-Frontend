// Local transport fixtures; interval merging, SQL and access enforcement are tested by Backend.
export const rollingCalendar = { from: '2026-11-22', to: '2026-12-21' }
export const annualCalendar = { from: '2026-01-01', to: '2026-12-31' }
export const quarterCalendar = { from: '2026-10-01', to: '2026-12-31' }
export const continuousWindow = { startUtc: '2026-11-21T23:00:00Z', endUtc: '2026-12-21T23:00:00Z' }
export const splitWindows = [
  { startUtc: '2026-12-02T06:15:00.100001Z', endUtc: '2026-12-02T06:15:00.100002Z' },
  { startUtc: '2026-12-02T06:15:00.100003+00:00', endUtc: '2026-12-02T06:15:00.200003Z' },
]
export const annualWindow = { startUtc: '2026-02-15T06:15:00.000001Z', endUtc: '2026-03-31T23:00:00Z' }
export const quarterWindow = { startUtc: '2026-11-01T07:15:00.000002Z', endUtc: '2026-12-01T23:00:00Z' }

export function reportAccessResponse(url, result, scenario) {
  if (!scenario || !/^\/api\/v1\/dashboard\/owner\/reports(?:\/export)?$/.test(url.pathname) || result?.status !== 200) return result
  const exporting = url.pathname.endsWith('/export')
  const { mode, calendar, windows, appliedDates, lateCsvGap } = scenario
  const q = url.searchParams
  const json = (status, body) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
  const problem = (status, code, extra = {}) => json(status, { statusCode: status, code, message: 'Synthetic ' + code, ...extra })
  if (mode === 'denied') return problem(403, 'PackageModuleUnavailable')
  const explicit = q.has('windowStartUtc') || q.has('windowEndUtc')
  const timeZone = 'Asia/Baku', dayStartHour = 3
  if (exporting && lateCsvGap?.window.startUtc === q.get('windowStartUtc') && lateCsvGap.window.endUtc === q.get('windowEndUtc')
      && calendar.from === q.get('from') && calendar.to === q.get('to') && q.get('dayStartHour') === '3') {
    return problem(400, 'PackageReportPeriodsSeparated', { reportAccess: { ...lateCsvGap.dates, timeZone, dayStartHour, windows } })
  }
  if (!explicit && mode === 'export-gap' && !exporting) {
    const data = JSON.parse(result.body).data
    return json(200, { data: { ...data, ...calendar } })
  }
  if (!explicit && windows.length > 1) {
    return problem(400, 'PackageReportPeriodsSeparated', { reportAccess: { ...calendar, timeZone, dayStartHour, windows } })
  }
  const selected = explicit ? windows.find(window => window.startUtc === q.get('windowStartUtc') && window.endUtc === q.get('windowEndUtc')) : windows[0]
  if (!selected || explicit && (calendar.from !== q.get('from') || calendar.to !== q.get('to') || q.get('dayStartHour') !== '3')) {
    return problem(403, 'PackageModuleUnavailable')
  }
  // Mirror DateTime.ToString("O") for CSV text, not the exact selectable strings in JSON.
  const csvUtc = value => {
    const [, second, fraction = ''] = /^(.{19})(?:\.(\d+))?(?:Z|\+00:00)$/.exec(value)
    return second + '.' + fraction.padEnd(7, '0') + 'Z'
  }
  if (exporting) {
    return explicit ? { ...result, body: `period_start_utc,period_end_utc_exclusive\r\n${csvUtc(selected.startUtc)},${csvUtc(selected.endUtc)}\r\n` } : result
  }
  const data = JSON.parse(result.body).data
  return json(200, { data: {
    ...data, ...appliedDates, effectiveWindow: explicit ? { startUtc: selected.startUtc.replace('+00:00', 'Z'), endUtc: selected.endUtc } : selected,
    timeZone, dayStartHour, generatedAtUtc: '2026-12-21T10:00:00Z', pageIndex: Number(q.get('pageIndex')),
    months: q.get('period') === 'year' ? Array.from({ length: 12 }, (_, index) => index === 1
      ? { month: index + 1, coverage: 'partial', amount: null, quantity: 3, incomplete: true }
      : index === 2 ? { month: index + 1, coverage: 'full', amount: 0, quantity: 0, incomplete: false }
        : { month: index + 1, coverage: 'outside-window', amount: null, quantity: null, incomplete: false }) : null,
  } })
}
