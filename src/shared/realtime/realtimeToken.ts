import { refreshAccessToken } from '../api/httpClient'
import { decodeJwtPayload } from '../auth/jwt'
import { getAccessToken, hasManualLogoutMarker, isCurrentBrowserSession } from '../auth/tokenStorage'

const EXPIRY_MARGIN_MS = 30_000
const REFRESH_RETRY_MS = 30_000

export function needsRealtimeTokenRefresh(token: string, now = Date.now(), margin = EXPIRY_MARGIN_MS) {
  const exp = decodeJwtPayload(token)?.exp
  // The server remains authoritative for legacy tokens without an expiry claim.
  return typeof exp === 'number' && Number.isFinite(exp) && exp * 1000 <= now + margin
}

export function createRealtimeTokenProvider(isCurrent: () => boolean) {
  const owner = decodeJwtPayload(getAccessToken())
  let stopped = false
  let pending: Promise<string> | undefined
  let lastAttemptAt = -Infinity
  let retryAfter = 0

  const canRetry = () => {
    const current = decodeJwtPayload(getAccessToken())
    return !stopped && isCurrent() && !hasManualLogoutMarker() && Boolean(current && owner &&
      String(current.userId) === String(owner.userId) && (current.sessionId || '') === (owner.sessionId || ''))
  }
  const currentToken = () => {
    if (!canRetry()) throw new Error('Realtime connection no longer owns the session.')
    return getAccessToken()
  }

  function get({ force = false }: { force?: boolean } = {}): Promise<string> {
    if (!canRetry()) return Promise.reject(new Error('Realtime connection no longer owns the session.'))
    if (pending) return pending
    const token = currentToken()
    const now = Date.now()
    const expiring = needsRealtimeTokenRefresh(token, now)
    // Another tab may own the shared refresh cookie, but this tab's valid JWT
    // can still authenticate its own transport. Never refresh the other tab's cookie.
    if (!isCurrentBrowserSession()) {
      if (!needsRealtimeTokenRefresh(token, now, 0)) return Promise.resolve(token)
      stopped = true
      return Promise.reject(new Error('Realtime token renewal requires this browser session.'))
    }
    if (!expiring && (!force || now - lastAttemptAt < REFRESH_RETRY_MS)) return Promise.resolve(token)
    if (now < retryAfter) return Promise.reject(new Error('Realtime token renewal will retry after backoff.'))
    lastAttemptAt = now
    const request = (async () => {
      try {
        await refreshAccessToken()
        // A stale refresh may return null after another request saved fresh credentials.
        const next = currentToken()
        if (needsRealtimeTokenRefresh(next)) throw new Error('Realtime token is still expired or expiring.')
        retryAfter = 0
        return next
      } catch (error) {
        retryAfter = Date.now() + REFRESH_RETRY_MS
        throw error
      }
    })()
    const work = request.finally(() => { if (pending === work) pending = undefined })
    pending = work
    return work
  }

  return { get, canRetry }
}
