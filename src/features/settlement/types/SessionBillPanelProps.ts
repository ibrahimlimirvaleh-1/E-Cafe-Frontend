import type { SessionBillResponse } from '../../../shared/api/ecafeApi'

export type SessionBillPanelProps = {
  restaurantId: string
  sessionId: number
  revision?: number
  onBillChange?: (bill: SessionBillResponse | null) => void
  onLoadingChange?: (loading: boolean) => void
  onPaymentCheckRequiredChange?: (required: boolean) => void
  blockNewPayments?: boolean
  timeZone?: string
}
