export type VisitReviewStaffRead = {
  data: { items: unknown[]; nextBeforeId: number | string | null } | null
  loading: boolean
  error: boolean
  reload: () => Promise<unknown>
  more: () => Promise<unknown>
}
