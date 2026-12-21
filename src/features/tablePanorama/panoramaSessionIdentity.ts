import { decodeJwtPayload, getUserFromToken } from '../../shared/auth/jwt'

// Expiry and credential IDs change on ordinary refresh; authorization/session claims do not.
export function panoramaSessionIdentity(token: string): string | null {
  if (!token) return ''
  const claims = decodeJwtPayload(token), user = getUserFromToken(token)
  if (!claims || !user) return null
  return JSON.stringify([
    user.userId, user.roleId, claims.sessionId, String(claims.sessionVersion ?? ''),
    user.permissions.slice().sort(),
    user.restaurantRoles.map(profile => `${profile.restaurantId}:${profile.roleId}`).sort(),
  ])
}
