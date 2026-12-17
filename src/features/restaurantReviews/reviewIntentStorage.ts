import { parseReviewIntent } from './reviewContracts'
import type { ReviewIntent } from './types/ReviewIntent'

export function readReviewIntent(key: string): ReviewIntent | null {
  const raw = sessionStorage.getItem(key)
  return raw === null ? null : parseReviewIntent(JSON.parse(raw))
}
export function saveReviewIntent(key: string, value: ReviewIntent) {
  const intent = parseReviewIntent(value), existing = readReviewIntent(key)
  if (existing && JSON.stringify(existing) !== JSON.stringify(intent)) throw Error('Pending review intent must be checked first')
  sessionStorage.setItem(key, JSON.stringify(intent))
  if (JSON.stringify(readReviewIntent(key)) !== JSON.stringify(intent)) throw Error('Review recovery data unavailable')
  return intent
}
export function clearReviewIntent(key: string, requestId: string) {
  if (readReviewIntent(key)?.requestId === requestId) sessionStorage.removeItem(key)
}
