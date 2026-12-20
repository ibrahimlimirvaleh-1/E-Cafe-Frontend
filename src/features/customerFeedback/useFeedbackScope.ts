import { useAuth } from '../../shared/auth/AuthContext'
import { decodeJwtPayload, getUserFromToken } from '../../shared/auth/jwt'
import { getAccessToken } from '../../shared/auth/tokenStorage'
import type { FeedbackAudience } from './types/FeedbackAudience'
import type { FeedbackScope } from './types/FeedbackScope'
import { getFeedbackAudienceStrategy } from './feedbackAudienceStrategies'

export function useFeedbackScope(audience: FeedbackAudience, restaurantId: number | null): FeedbackScope | null {
  const auth = useAuth(), global = getUserFromToken(getAccessToken()), claims = decodeJwtPayload(getAccessToken()), user = auth.user
  const allowed = getFeedbackAudienceStrategy(audience)?.canAccess(user, global?.roleId, restaurantId) === true
  if (!auth.isAuthReady || !auth.isProfileVerified || !user || global?.userId !== user.userId || !allowed || typeof claims?.sessionId !== 'string' || !claims.sessionId) return null
  const epoch = auth.scopeRevision.split(':')[0], role = user.roleId, selected = user.restaurantId, userId = user.userId, session = claims.sessionId
  return { audience, restaurantId, key: `ecafe.feedback.v1:${encodeURIComponent(userId)}:${encodeURIComponent(session)}:${audience}:${restaurantId ?? ''}`,
    current: () => auth.isCurrentSession(userId, epoch, role, selected) && decodeJwtPayload(getAccessToken())?.sessionId === session }
}
