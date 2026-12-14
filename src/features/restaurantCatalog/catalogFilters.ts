import type { CatalogFilterState } from './CatalogFilterState'

export const emptyCatalogFilters: CatalogFilterState = { search: '', openNow: false, reservationDate: '', depositMode: 'all', maximum: '', groupId: '' }

// Preserve decimal precision when serializing the customer's ceiling to .NET decimal.
export function canonicalDeposit(value: string): string | null {
  const text = value.trim().replace(',', '.')
  if (!text) return ''
  if (!/^\d+(?:\.\d+)?$/.test(text)) return null
  const [whole, fraction = ''] = text.split('.')
  const digits = whole.replace(/^0+(?=\d)/, '')
  const tail = fraction.replace(/0+$/, '')
  if (tail.length > 28 || BigInt(digits + tail) > 79228162514264337593543950335n) return null
  return digits + (tail ? '.' + tail : '')
}

export function catalogDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function validateCatalogFilters(draft: CatalogFilterState): 'maximum' | 'reservationDate' | null {
  if (draft.reservationDate && !catalogDate(draft.reservationDate)) return 'reservationDate'
  if (draft.depositMode === 'maximum' && canonicalDeposit(draft.maximum) === null) return 'maximum'
  return null
}

export function catalogQuery(filters: CatalogFilterState, pageNumber: number, pageSize: number) {
  if (validateCatalogFilters(filters)) throw new Error('Invalid catalog filters')
  const query = new URLSearchParams({ PageNumber: String(pageNumber), PageSize: String(pageSize) })
  if (filters.search.trim()) query.set('Search', filters.search.trim())
  if (filters.openNow) query.set('OpenNow', 'true')
  if (filters.reservationDate) query.set('ReservationDate', filters.reservationDate)
  if (filters.depositMode === 'free') query.set('DepositFreeOnly', 'true')
  if (filters.depositMode === 'maximum') {
    const maximum = canonicalDeposit(filters.maximum)
    if (maximum !== null && maximum !== '') query.set('MaxDepositAmount', maximum)
  }
  if (filters.groupId) {
    if (!/^[1-9]\d*$/.test(filters.groupId) || Number(filters.groupId) > 2147483647) throw new Error('Invalid restaurant group')
    query.set('RestaurantGroupId', filters.groupId)
  }
  return '?' + query.toString()
}
