export type CatalogFilterState = {
  search: string
  openNow: boolean
  reservationDate: string
  depositMode: 'all' | 'free' | 'maximum'
  maximum: string
  groupId: string
}
