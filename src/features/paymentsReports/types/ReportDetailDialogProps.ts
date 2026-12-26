import type { ReactNode } from 'react'

export type ReportDetailDialogProps = {
  title: string
  onClose: () => void
  children: ReactNode
}
