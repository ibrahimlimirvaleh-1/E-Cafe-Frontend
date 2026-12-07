import type { ManagerRefundOperation } from './ManagerRefundOperation'
import type { RefundPayment } from './RefundPayment'

export type ManagerRefundContext = {
  restaurantId: number
  orderId: number
  tableSessionId: number | null
  capability: {
    canCreate: boolean
    isTest: boolean
    mode: 'Simulation' | 'Disabled'
    blockedCode: string | null
    reasonMinLength: number
    reasonMaxLength: number
    managerNoteMinLength: number
    managerNoteMaxLength: number
    supportedMethods: string[]
    supportsSimulation: boolean
  }
  payments: RefundPayment[]
  refunds: ManagerRefundOperation[]
}
