import type { ManagerRefundContext } from './ManagerRefundContext'
import type { RefundPayment } from './RefundPayment'

export type ManagerRefundControllerInput = {
  context: ManagerRefundContext
  payment: RefundPayment
  refundId: number
  onBusy: (busy: boolean) => void
  revalidate: () => void
}
