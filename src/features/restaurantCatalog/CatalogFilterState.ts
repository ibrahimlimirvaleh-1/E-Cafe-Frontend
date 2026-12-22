import type { CatalogMinimumRating } from './CatalogMinimumRating'

export type CatalogFilterState = {
  search: string
  openNow: boolean
  depositMode: 'all' | 'free' | 'maximum'
  maximum: string
  groupId: string
  minimumRating: CatalogMinimumRating
}
