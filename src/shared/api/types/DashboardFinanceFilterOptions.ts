export type DashboardFinanceFilterOptions = {
  paymentMethodIds: number[]
  salesWaiters: Array<{ id: number; name: string | null }>
  paymentRecorders: Array<{ id: number; name: string | null }>
}
