import { useRef } from 'react'
import { useAuth } from '../../shared/auth/AuthContext'
import { hasPermission, RoleIds } from '../../shared/auth/authz'
import { decodeJwtPayload } from '../../shared/auth/jwt'
import { getAccessToken } from '../../shared/auth/tokenStorage'
import type { ManualPaymentScope } from './types/ManualPaymentScope'

export function useManualPaymentScope(restaurantId: number, tableSessionId: number): ManualPaymentScope | null {
  const auth = useAuth(), user = auth.user
  const claims = decodeJwtPayload(getAccessToken()), loginSessionId = typeof claims?.sessionId === 'string' ? claims.sessionId : ''
  const key = `${auth.scopeRevision}:${user?.userId}:${user?.roleId}:${restaurantId}:${tableSessionId}:${loginSessionId}`
  const previous = useRef(key), generation = useRef(0)
  if (previous.current !== key) { previous.current = key; generation.current++ }
  const ownGeneration = generation.current
  if (!user || !auth.isProfileVerified || user.roleId !== RoleIds.Manager && user.roleId !== RoleIds.Waiter || user.restaurantId !== String(restaurantId) || !hasPermission(user, 'ManagePayments') || !loginSessionId || !Number.isInteger(restaurantId) || restaurantId <= 0 || restaurantId > 2147483647 || !Number.isInteger(tableSessionId) || tableSessionId <= 0 || tableSessionId > 2147483647) return null
  return { key, userId: user.userId, loginSessionId, restaurantId, tableSessionId, current: () => previous.current === key && generation.current === ownGeneration && decodeJwtPayload(getAccessToken())?.sessionId === loginSessionId && auth.isCurrentSession(user.userId, auth.scopeRevision.split(':')[0], user.roleId, user.restaurantId) }
}
