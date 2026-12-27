import type { ReactNode } from 'react'

export type ReservationPreorderDialogProps = {
  isOpen: boolean
  isSubmitting?: boolean
  onCancel: () => void
  onSkip: () => void
  onChooseProducts?: () => void
  depositAmount?: number
  summary: ReactNode
  limitedSeatingMessage?: string | null
  acceptsLimitedSeating?: boolean
  onAcceptLimitedSeating?: (accepted: boolean) => void
}
