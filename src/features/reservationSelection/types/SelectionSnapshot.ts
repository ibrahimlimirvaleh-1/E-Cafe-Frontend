import type { SelectionLine } from './SelectionLine'

export type SelectionSnapshot = {
  reservationId: number
  restaurantId: number
  revision: number
  active: boolean
  mode: 'edit' | 'reduceOnly' | 'readOnly'
  readOnlyReasonCode: string | null
  storageSupported: true
  canCreateSelection: boolean
  canConvertToOrder: false
  maxNoteLength: number
  items: SelectionLine[]
  calculableTotal: number
  updatedAt: string | null
}
