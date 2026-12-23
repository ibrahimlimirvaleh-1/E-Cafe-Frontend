export type ManualPaymentScope = {
  key: string
  userId: string
  loginSessionId: string
  restaurantId: number
  tableSessionId: number
  current: () => boolean
}
