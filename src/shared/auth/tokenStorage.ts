import { deleteCookie } from './cookieStorage'
import { decodeJwtPayload } from './jwt'

export const ACCESS_TOKEN_COOKIE = 'ecafe_access_token'
const LEGACY_TOKEN_COOKIE = 'token'
const ACCESS_TOKEN_STORAGE_KEY = 'ecafe.accessToken'
const REFRESH_TOKEN_STORAGE_KEY = 'ecafe.refreshToken'
const MANUAL_LOGOUT_STORAGE_KEY = 'ecafe.manualLogoutAt'
export const BROWSER_LOGOUT_STORAGE_KEY = 'ecafe.browserLogout'
const BROWSER_SESSION_STORAGE_KEY = 'ecafe.browserSession'

let accessTokenInMemory = ''
let authRevision = 0
let manualLogoutInThisTab: boolean | undefined

type BrowserLogoutSignal = {
  version: 1
  id: string
  userId: string
  sessionId: string
  sessionVersion: string
}

export type AuthTokens = {
  accessToken: string
  refreshToken?: string
}

export function getAccessToken() {
  return accessTokenInMemory
}

export function getAuthRevision() {
  return authRevision
}

export function saveAuthTokens(tokens: AuthTokens, { newLogin = false } = {}) {
  const target = logoutTarget(tokens.accessToken)
  const current = logoutTarget(accessTokenInMemory)
  const browserSession = readBrowserSession()
  if (!newLogin && ((current?.sessionId && (!target || target.userId !== current.userId || target.sessionId !== current.sessionId)) ||
    (browserSession && (!target || target.userId !== browserSession.userId || target.sessionId !== browserSession.sessionId)))) return false
  authRevision += 1
  clearManualLogoutMarker()
  clearLegacyAuthState()
  accessTokenInMemory = tokens.accessToken
  recordBrowserSession(tokens.accessToken)
  return true
}

export function withBrowserAuthCookieLock<T>(operation: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  signal?.throwIfAborted()
  return typeof navigator !== 'undefined' && navigator.locks?.request
    ? signal ? navigator.locks.request('ecafe.auth-cookie', { signal }, operation) : navigator.locks.request('ecafe.auth-cookie', operation) : operation()
}

export function clearAuthTokens() {
  authRevision += 1
  accessTokenInMemory = ''
  clearLegacyAuthState()
}

export function markManualLogout() {
  manualLogoutInThisTab = true
  if (typeof window !== 'undefined' && isCurrentBrowserSession()) {
    try { window.localStorage.setItem(MANUAL_LOGOUT_STORAGE_KEY, String(Date.now())) } catch { /* Local logout still works when storage is unavailable. */ }
  }
}

export function hasManualLogoutMarker() {
  if (manualLogoutInThisTab === undefined) {
    try { manualLogoutInThisTab = typeof window !== 'undefined' && Boolean(window.localStorage.getItem(MANUAL_LOGOUT_STORAGE_KEY)) }
    catch { manualLogoutInThisTab = false }
  }
  return manualLogoutInThisTab
}

export function clearManualLogoutMarker() {
  manualLogoutInThisTab = false
  if (typeof window !== 'undefined') {
    try { window.localStorage.removeItem(MANUAL_LOGOUT_STORAGE_KEY) } catch { /* In-memory auth remains tab-local. */ }
  }
}

function logoutTarget(token: string) {
  const claims = decodeJwtPayload(token)
  if (!claims || !['string', 'number'].includes(typeof claims.userId)) return null
  const userId = String(claims.userId)
  const sessionId = typeof claims.sessionId === 'string' ? claims.sessionId : ''
  const sessionVersion = typeof claims.sessionVersion === 'number' && Number.isSafeInteger(claims.sessionVersion) && claims.sessionVersion >= 0
    ? String(claims.sessionVersion) : typeof claims.sessionVersion === 'string' && /^\d{1,16}$/.test(claims.sessionVersion) ? claims.sessionVersion : ''
  return userId && userId.length <= 128 && sessionId.length <= 256 ? { userId, sessionId, sessionVersion } : null
}

function readBrowserSession() {
  try {
    const value = typeof window === 'undefined' ? null : window.localStorage.getItem(BROWSER_SESSION_STORAGE_KEY)
    if (!value || value.length > 1024) return null
    const session = JSON.parse(value)
    return session && typeof session.userId === 'string' && session.userId.length > 0 && session.userId.length <= 128 &&
      typeof session.sessionId === 'string' && session.sessionId.length > 0 && session.sessionId.length <= 256 &&
      typeof session.sessionVersion === 'string' && /^\d{1,16}$/.test(session.sessionVersion)
      ? session as { userId: string; sessionId: string; sessionVersion: string } : null
  } catch { return null }
}

export function recordBrowserSession(token: string) {
  const target = logoutTarget(token)
  if (target?.sessionId && target.sessionVersion && typeof window !== 'undefined') {
    try { window.localStorage.setItem(BROWSER_SESSION_STORAGE_KEY, JSON.stringify(target)) } catch { /* Tokens remain tab-local when storage is unavailable. */ }
  }
}

export function isCurrentBrowserSession() {
  const session = readBrowserSession()
  if (!session) return true
  const target = logoutTarget(getAccessToken())
  return Boolean(target && target.userId === session.userId && target.sessionId === session.sessionId)
}

export function publishBrowserLogout() {
  const target = logoutTarget(getAccessToken())
  if (!target || typeof window === 'undefined') return
  const signal: BrowserLogoutSignal = { ...target, version: 1, id: `${Date.now()}:${Math.random().toString(36).slice(2)}` }
  // Only non-credential session identifiers are shared, never either token.
  try { window.localStorage.setItem(BROWSER_LOGOUT_STORAGE_KEY, JSON.stringify(signal)) } catch { /* Server validation remains the fallback. */ }
}

function readBrowserLogout(value: string | null): BrowserLogoutSignal | null {
  if (!value || value.length > 1024) return null
  try {
    const signal = JSON.parse(value) as Partial<BrowserLogoutSignal>
    return signal?.version === 1 && typeof signal.id === 'string' && signal.id.length > 0 && signal.id.length <= 128 &&
      typeof signal.userId === 'string' && signal.userId.length > 0 && signal.userId.length <= 128 &&
      typeof signal.sessionId === 'string' && signal.sessionId.length <= 256 &&
      typeof signal.sessionVersion === 'string' && /^(?:\d{1,16})?$/.test(signal.sessionVersion) ? signal as BrowserLogoutSignal : null
  } catch { return null }
}

function latestBrowserLogout() {
  try { return typeof window === 'undefined' ? null : readBrowserLogout(window.localStorage.getItem(BROWSER_LOGOUT_STORAGE_KEY)) }
  catch { return null }
}

function logoutAction(signal: BrowserLogoutSignal | null, token: string) {
  const target = logoutTarget(token)
  if (!signal || !target || signal.userId !== target.userId) return null
  if (!signal.sessionId || !target.sessionId || !signal.sessionVersion || !target.sessionVersion) return 'reconcile'
  return signal.sessionId === target.sessionId && signal.sessionVersion === target.sessionVersion ? 'logout' : null
}

export function browserLogoutAction(event: StorageEvent) {
  if (event.key !== BROWSER_LOGOUT_STORAGE_KEY || !event.newValue) return null
  try {
    if (event.storageArea !== window.localStorage || window.localStorage.getItem(event.key) !== event.newValue) return null
  } catch { return null }
  return logoutAction(readBrowserLogout(event.newValue), getAccessToken())
}

export function isBrowserLogoutForToken(token: string) {
  return logoutAction(latestBrowserLogout(), token) === 'logout'
}

function clearLegacyAuthState() {
  clearLegacyAuthCookies()
  removeSessionValue(ACCESS_TOKEN_STORAGE_KEY)
  removeSessionValue(REFRESH_TOKEN_STORAGE_KEY)
}

function clearLegacyAuthCookies() {
  deleteCookie(LEGACY_TOKEN_COOKIE)
  deleteCookie(ACCESS_TOKEN_COOKIE)
}

function removeSessionValue(key: string) {
  if (typeof window !== 'undefined') {
    window.sessionStorage.removeItem(key)
  }
}
