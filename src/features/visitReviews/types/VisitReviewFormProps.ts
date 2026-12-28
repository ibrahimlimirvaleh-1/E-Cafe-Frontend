import type { ReactNode } from 'react'

export type VisitReviewFormProps = {
  rating: number | null
  comment: string
  setRating: (rating: number) => void
  setComment: (comment: string) => void
  onSubmit: () => void
  onClose: () => void
  editing: boolean
  busy: boolean
  locked: boolean
  commentLimit?: number
  error?: string
  children?: ReactNode
}
