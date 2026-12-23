export function reservationReturnPath(from: unknown): string | null {
  let pathname: string, search: string
  if (typeof from === 'string') {
    if (!from.startsWith('/') || from.startsWith('//') || /[\\\s#]/.test(from)) return null
    const index = from.indexOf('?')
    pathname = index < 0 ? from : from.slice(0, index)
    search = index < 0 ? '' : from.slice(index)
  } else if (from && typeof from === 'object' && 'pathname' in from && typeof from.pathname === 'string') {
    pathname = from.pathname
    search = 'search' in from && typeof from.search === 'string' ? from.search : ''
  } else return null
  const match = /^\/restaurants\/([1-9]\d*)\/reserve$/.exec(pathname)
  if (!match || Number(match[1]) > 2147483647 || search && !search.startsWith('?')) return null
  const params = new URLSearchParams(search)
  if ([...params.keys()].some(key => key !== 'reservationDate') || params.getAll('reservationDate').length > 1) return null
  const date = params.get('reservationDate')
  if (!date) return params.size ? null : pathname
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const parsed = new Date(`${date}T00:00:00Z`)
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return null
  return `${pathname}?${new URLSearchParams({ reservationDate: date })}`
}
