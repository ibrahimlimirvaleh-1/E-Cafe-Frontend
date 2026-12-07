import type { ManagerRefundDraft } from './ManagerRefundDraft'
import type { ManagerRefundLine } from './ManagerRefundLine'
import type { ManagerRefundResult } from './ManagerRefundResult'
import type { ManagerRefundReview } from './ManagerRefundReview'
import type { ManagerRefundStatus } from './ManagerRefundStatus'
import type { ManagerRefundSummary } from './ManagerRefundSummary'
import type { ManagerRefundTextLimits } from './ManagerRefundTextLimits'

export type ManagerRefundFlowProps = {
  orderId: number
  timeZone: string
  stage: 'select' | 'review' | 'result'
  summary: ManagerRefundSummary
  lines: ManagerRefundLine[]
  limits: ManagerRefundTextLimits
  draft: ManagerRefundDraft
  review: ManagerRefundReview | null
  result: ManagerRefundResult | null
  consent: boolean
  busy: boolean
  error: string
  canCheck: boolean
  canRetry: boolean
  onDraft: (draft: ManagerRefundDraft) => void
  onConsent: (consent: boolean) => void
  onBack: () => void
  onEdit: () => void
  onReview: () => void
  onSubmit: () => void
  onCheck: () => void
  onRetry: () => void
  onSimulate?: (status: ManagerRefundStatus) => void
}
