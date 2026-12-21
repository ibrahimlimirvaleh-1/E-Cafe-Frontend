import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../shared/auth/AuthContext'
import { decodeJwtPayload, getUserFromToken } from '../../shared/auth/jwt'
import { getAccessToken } from '../../shared/auth/tokenStorage'
import { panoramaSessionIdentity } from './panoramaSessionIdentity'
import { panoramaId } from './panoramaApi'
import type { PanoramaScope } from './types/PanoramaScope'

export function usePanoramaScope(restaurantId: number, management = false): PanoramaScope | null {
  const auth = useAuth(), { i18n } = useTranslation(), user = auth.user, token = getAccessToken(), global = getUserFromToken(token), session = decodeJwtPayload(token)?.sessionId
  const sessionIdentity = panoramaSessionIdentity(token)
  const identity = `${restaurantId}:${auth.scopeRevision}:${sessionIdentity}:${i18n.resolvedLanguage}:${user?.userId}:${user?.roleId}:${user?.restaurantId}:${String(session)}`
  const latest = useRef({ identity, generation: 0 }); if (latest.current.identity !== identity) latest.current = { identity, generation: latest.current.generation + 1 }
  const generation = latest.current.generation
  if (!panoramaId(restaurantId)) return null
  const current = () => latest.current.identity === identity && latest.current.generation === generation && panoramaSessionIdentity(getAccessToken()) === sessionIdentity && (!user || auth.isCurrentSession(user.userId, auth.scopeRevision.split(':')[0], user.roleId, user.restaurantId))
  if (!management) return { audience: 'public', restaurantId, key: identity, viewKey: identity, current }
  if (!auth.isAuthReady || !auth.isProfileVerified || !user || global?.userId !== user.userId || typeof session !== 'string' || !session) return null
  const admin = user.roleId === '1' && global.roleId === '1' && user.permissions.some(p => p === 'ManageTablePanoramas' || p === '36')
  const manager = user.roleId === '3' && user.restaurantId === String(restaurantId) && user.profiles.some(p => p.restaurantId === String(restaurantId) && p.roleId === '3' && p.isActive !== false)
  if (!admin && !manager) return null
  return { audience: admin ? 'admin' : 'manager', restaurantId, viewKey: identity, key: `ecafe.panorama.v1:${encodeURIComponent(user.userId)}:${encodeURIComponent(session)}:${admin ? 'admin' : 'manager'}:${restaurantId}`, current: () => current() && decodeJwtPayload(getAccessToken())?.sessionId === session }
}
