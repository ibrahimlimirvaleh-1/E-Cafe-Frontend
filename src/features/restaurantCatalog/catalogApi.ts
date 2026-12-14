import { httpClient } from '../../shared/api/httpClient'
import { mapRestaurant } from '../../shared/api/mappers'
import type { CatalogGroup } from './CatalogGroup'
import type { CatalogPage } from './CatalogPage'
import { catalogDate } from './catalogFilters'

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid catalog response')
  return value as Record<string, unknown>
}
const integer = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

export function parseCatalogGroups(raw: unknown): CatalogGroup[] {
  if (!Array.isArray(raw)) throw new Error('Invalid catalog groups')
  const seen = new Set<number>()
  return raw.map(value => {
    const r = record(value)
    if (!integer(r.id) || r.id <= 0 || r.id > 2147483647 || typeof r.name !== 'string' || !r.name.trim() || seen.has(r.id)) throw new Error('Invalid catalog group')
    seen.add(r.id)
    return { id: r.id, name: r.name }
  })
}

export function parseCatalogPage(raw: unknown, pageNumber: number, pageSize: number, reservationDate = ''): CatalogPage {
  const r = record(raw)
  if (!Array.isArray(r.items) || !integer(r.pageIndex) || r.pageIndex !== pageNumber || !integer(r.totalPages) || !integer(r.totalCount) ||
    r.totalPages !== Math.ceil(r.totalCount / pageSize) || typeof r.hasPreviousPage !== 'boolean' || typeof r.hasNextPage !== 'boolean' ||
    r.hasPreviousPage !== (pageNumber > 1) || r.hasNextPage !== (pageNumber < r.totalPages) ||
    r.items.length !== Math.min(pageSize, Math.max(0, r.totalCount - (pageNumber - 1) * pageSize))) throw new Error('Invalid catalog pagination')
  const seen = new Set<number>()
  const items = r.items.map(value => {
    const item = record(value)
    if (!integer(item.id) || item.id <= 0 || seen.has(item.id) || typeof item.name !== 'string' || !item.name.trim() ||
      typeof item.depositAmount !== 'number' || !Number.isFinite(item.depositAmount) || item.depositAmount < 0 || !catalogDate(item.depositDate) ||
      (reservationDate && item.depositDate !== reservationDate) || typeof item.isOpen !== 'boolean') throw new Error('Invalid catalog restaurant')
    seen.add(item.id)
    const restaurant = mapRestaurant(item)
    return { ...restaurant, image: Array.isArray(item.imageUrls) && item.imageUrls.length ? restaurant.image : '', depositAmount: item.depositAmount, depositDate: item.depositDate }
  })
  return { items, pageIndex: r.pageIndex, totalCount: r.totalCount, totalPages: r.totalPages, hasPreviousPage: r.hasPreviousPage, hasNextPage: r.hasNextPage }
}

const options = (signal: AbortSignal) => ({ signal, cache: 'no-store' as const, skipAuthRefresh: true, sessionEffects: 'none' as const })
export const catalogApi = {
  async groups(signal: AbortSignal) { return parseCatalogGroups((await httpClient<unknown>('/public/restaurants/groups', options(signal))).data) },
  async page(query: string, pageNumber: number, pageSize: number, date: string, signal: AbortSignal) {
    return parseCatalogPage((await httpClient<unknown>('/public/restaurants' + query, options(signal))).data, pageNumber, pageSize, date)
  },
}
