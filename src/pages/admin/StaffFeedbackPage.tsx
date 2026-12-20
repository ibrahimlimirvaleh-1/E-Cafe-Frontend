import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../../shared/auth/AuthContext'
import { useFeedbackScope } from '../../features/customerFeedback/useFeedbackScope'
import { useFeedbackRuntime } from '../../features/customerFeedback/useFeedbackRuntime'
import { FeedbackInbox } from '../../features/customerFeedback/FeedbackInbox'
import type { FeedbackScope } from '../../features/customerFeedback/types/FeedbackScope'
import type { FeedbackAudience } from '../../features/customerFeedback/types/FeedbackAudience'

export default function StaffFeedbackPage({ audience }: { audience: Exclude<FeedbackAudience, 'customer'> }) {
  const { t } = useTranslation(), { user, scopeRevision } = useAuth(), [params] = useSearchParams()
  const raw = params.get('restaurantId') ?? (audience === 'manager' ? user?.restaurantId : null)
  const restaurantId = raw && /^[1-9]\d*$/.test(raw) && Number(raw) <= 2147483647 ? Number(raw) : null
  const scope = useFeedbackScope(audience, restaurantId)
  if (raw && restaurantId === null || !scope) return <main className="page"><p role="alert">{t('ui.feedback.accessLost')}</p></main>
  return <StaffFeedbackRuntime key={`${scope.key}:${scopeRevision}`} scope={scope} />
}
function StaffFeedbackRuntime({ scope }: { scope: FeedbackScope }) {
  const runtime = useFeedbackRuntime(scope)
  return <FeedbackInbox runtime={runtime} />
}
