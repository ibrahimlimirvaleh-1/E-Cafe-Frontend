export type ClosedSaleCorrectionContext = {
  restaurantId: number
  orderId: number
  tableSessionId: number | null
  canRecord: boolean
  lines: Array<{
    orderItemId: number
    product: string
    remainingQuantity: number
    originalUnitPrice: number
    historicalCommissionRate: number
  }>
}
