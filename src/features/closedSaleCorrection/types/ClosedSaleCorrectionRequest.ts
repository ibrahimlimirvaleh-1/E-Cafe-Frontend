export type ClosedSaleCorrectionRequest = {
  requestId: string
  orderItemId: number
  quantity: number
  expectedRemainingQuantity: number
  kind: 'wrong-sale' | 'duplicate-sale'
  reason: string
}
