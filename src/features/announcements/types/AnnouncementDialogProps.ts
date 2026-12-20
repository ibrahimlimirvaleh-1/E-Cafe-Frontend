import type { ReactNode } from 'react'

export type AnnouncementDialogProps = {
  id?: string
  title: string
  busy?: boolean
  onClose: () => void
  children: ReactNode
}
