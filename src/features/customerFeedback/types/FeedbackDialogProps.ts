import type { ReactNode } from 'react'

export interface FeedbackDialogProps {
  title: string
  description?: string
  children: ReactNode
  onClose: () => void
  returnFocus?: () => void
}
