import type { ReactNode } from 'react'

export type ReviewDialogProps = {
  title: string
  context: string
  busy: boolean
  onClose: () => void
  children: ReactNode
  compact?: boolean
  returnFocus?: () => void
  fallbackFocus?: () => void
  visitComposer?: { label: string; icon: ReactNode }
}
