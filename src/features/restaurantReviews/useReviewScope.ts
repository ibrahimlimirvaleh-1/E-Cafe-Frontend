import { useAuth } from '../../shared/auth/AuthContext'
import { decodeJwtPayload, getUserFromToken } from '../../shared/auth/jwt'
import { getAccessToken } from '../../shared/auth/tokenStorage'
import { customerReviewAccess, managerReviewAccess, moderationReviewAccess } from './reviewAccess'
import type { ReviewScope } from './types/ReviewScope'

export function useReviewScope(restaurantId: number, mode: ReviewScope['mode']): ReviewScope | null {
  const auth = useAuth(), token = getAccessToken(), global = getUserFromToken(token), claims = decodeJwtPayload(token)
  const allowed = mode === 'reaction' || (mode === 'customer' ? customerReviewAccess(auth.user, global?.roleId) : mode === 'manager' ? managerReviewAccess(auth.user, restaurantId) : moderationReviewAccess(auth.user, global?.roleId))
  if (!auth.isAuthReady || !auth.isProfileVerified || !auth.user || global?.userId !== auth.user.userId || !allowed || typeof claims?.sessionId !== 'string' || !claims.sessionId) return null
  const userId = auth.user.userId, epoch = auth.scopeRevision.split(':')[0], roleId = auth.user.roleId, selectedRestaurant = auth.user.restaurantId
  return { restaurantId, mode, key: `ecafe.reviewIntent.v1:${encodeURIComponent(userId)}:${encodeURIComponent(claims.sessionId)}:${roleId}:${restaurantId}${mode === 'reaction' ? ':reaction' : ''}`, current: () => auth.isCurrentSession(userId, epoch, roleId, selectedRestaurant) && decodeJwtPayload(getAccessToken())?.sessionId === claims.sessionId }
}
