export type ManagerRefundQuantityFieldProps = {
  name: string
  availableQuantity: number
  rawQuantity: string
  selected: boolean
  disabled: boolean
  onQuantityChange: (value: string) => void
}
