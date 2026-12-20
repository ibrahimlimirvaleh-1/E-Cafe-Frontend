export interface FeedbackMessageDraft {
  body: string
  reason: string
  file: File | null
  imageFileId: number | null
}
