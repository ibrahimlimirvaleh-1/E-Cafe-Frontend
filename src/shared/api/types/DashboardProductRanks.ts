export type DashboardProductRanks = {
  top: Array<{ itemId: number; name: string; quantity: number; amount: number }>
  least: Array<{ itemId: number; name: string; quantity: number; amount: number }>
  neverSoldTotal: number
}
