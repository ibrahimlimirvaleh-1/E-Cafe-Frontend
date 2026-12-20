import type { FeedbackImagePolicy } from './FeedbackImagePolicy'

export interface FeedbackAttachmentProps {
  file: File | null
  onChange: (file: File | null) => void
  policy: FeedbackImagePolicy | null
  disabled: boolean
}
