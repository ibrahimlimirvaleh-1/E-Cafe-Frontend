export type ManualPaymentPanelProps = {
  restaurantId: number
  tableSessionId: number
  revision: number
  blocked?: boolean
  timeZone?: string
  setLock: (locked: boolean) => void
  onApplied: () => Promise<unknown>
  onAccessLost: () => void
}
