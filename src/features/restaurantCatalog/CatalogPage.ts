import type { CatalogRestaurant } from './CatalogRestaurant'

export type CatalogPage = {
  items: CatalogRestaurant[]
  pageIndex: number
  totalPages: number
  totalCount: number
  hasPreviousPage: boolean
  hasNextPage: boolean
}
