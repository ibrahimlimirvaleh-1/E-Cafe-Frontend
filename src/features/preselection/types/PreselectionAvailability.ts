export type PreselectionAvailability = {
  restaurantId: number
  enabled: boolean
  ready: boolean
  canCreateSelection: boolean
  existingSelectionSupported: boolean
  unavailableReasonCode: string | null
}
