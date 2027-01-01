export type DashboardReportMonth = {
  month: number
  quantity: number | null
  amount: number | null
  incomplete: boolean
  coverage?: 'full' | 'partial' | 'outside-window' | null
}
