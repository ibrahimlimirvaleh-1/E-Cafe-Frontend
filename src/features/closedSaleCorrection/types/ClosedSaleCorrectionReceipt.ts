export type ClosedSaleCorrectionReceipt = {
  id: number
  requestId: string
  restaurantId: number
  tableSessionId: number
  orderId: number
  orderItemId: number
  salesWaiterId: number
  quantity: number
  remainingQuantity: number
  salesAdjustment: number
  commissionAdjustment: number
  kind: 'wrong-sale' | 'duplicate-sale'
  reason: string
  recordedAtUtc: string
}
