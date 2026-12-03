import { i18n } from '../i18n/i18n'
import { getAuthRevision, isCurrentBrowserSession, recordBrowserSession, withBrowserAuthCookieLock, type AuthTokens } from '../auth/tokenStorage'
import { ApiError, httpClient } from './httpClient'
import { endpoints } from './endpoints'

export type MfaChallenge = { mfaRequired: true; challengeToken: string; expiresAt: string; accessToken?: never }
export type LoginResponse = AuthTokens | MfaChallenge
export type MfaStatus = { enabled: boolean; required: boolean; recoveryCodesRemaining: number; canReplaceAuthenticator: boolean; recoveryAuthorizationExpiresAt: string | null }
export type MfaEnrollment = { sharedKey: string; authenticatorUri: string; expiresAt: string }

function invalid(): never { throw new Error(i18n.t('ui.mfa.failed')) }
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid()
  return value as Record<string, unknown>
}
function date(value: unknown): value is string { return typeof value === 'string' && Number.isFinite(Date.parse(value)) }
export function parseMfaChallenge(value: unknown): MfaChallenge | null {
  const r = object(value)
  if (r.mfaRequired === undefined || r.mfaRequired === false) return null
  if (r.mfaRequired !== true || typeof r.challengeToken !== 'string' || !r.challengeToken.trim() || r.challengeToken.length > 4096 || !date(r.expiresAt) || r.accessToken || r.refreshToken) return invalid()
  return { mfaRequired: true, challengeToken: r.challengeToken, expiresAt: r.expiresAt }
}
export function isMfaChallenge(value: LoginResponse): value is MfaChallenge { return 'mfaRequired' in value && value.mfaRequired === true }
export function validMfaCode(code: string, recovery = false) { return recovery ? /^[A-Fa-f0-9]{32}$/.test(code.trim()) : /^\d{6}$/.test(code) }
export function parseMfaStatus(value: unknown): MfaStatus {
  const r = object(value)
  if (typeof r.enabled !== 'boolean' || typeof r.required !== 'boolean' || !Number.isSafeInteger(r.recoveryCodesRemaining) || Number(r.recoveryCodesRemaining) < 0 || Number(r.recoveryCodesRemaining) > 100) return invalid()
  const hasRecoveryAuthorization = 'canReplaceAuthenticator' in r || 'recoveryAuthorizationExpiresAt' in r
  if (hasRecoveryAuthorization && (typeof r.canReplaceAuthenticator !== 'boolean' || (r.recoveryAuthorizationExpiresAt !== null && !date(r.recoveryAuthorizationExpiresAt)) || (r.canReplaceAuthenticator && (!r.enabled || !date(r.recoveryAuthorizationExpiresAt))))) return invalid()
  // An older backend never grants replacement implicitly.
  return { enabled: r.enabled, required: r.required, recoveryCodesRemaining: Number(r.recoveryCodesRemaining), canReplaceAuthenticator: r.canReplaceAuthenticator === true, recoveryAuthorizationExpiresAt: date(r.recoveryAuthorizationExpiresAt) ? r.recoveryAuthorizationExpiresAt : null }
}
export function parseMfaEnrollment(value: unknown): MfaEnrollment {
  const r = object(value)
  if (typeof r.sharedKey !== 'string' || !/^[A-Z2-7]{16,128}$/.test(r.sharedKey) || typeof r.authenticatorUri !== 'string' || r.authenticatorUri.length > 2048 || !date(r.expiresAt)) return invalid()
  let uri: URL
  try { uri = new URL(r.authenticatorUri) } catch { return invalid() }
  if (uri.protocol !== 'otpauth:' || uri.hostname !== 'totp' || uri.searchParams.get('secret') !== r.sharedKey) return invalid()
  return { sharedKey: r.sharedKey, authenticatorUri: r.authenticatorUri, expiresAt: r.expiresAt }
}
export function parseRecoveryCodes(value: unknown): string[] {
  const codes = object(value).recoveryCodes
  if (!Array.isArray(codes) || !codes.length || codes.length > 20 || codes.some(code => typeof code !== 'string' || !validMfaCode(code, true)) || new Set(codes).size !== codes.length) return invalid()
  return [...codes] as string[]
}

const sensitive = { method: 'POST', skipAuthRefresh: true, suppressAuthExpiredEvent: true, sessionEffects: 'none' as const }
function updateMfa(path: string, body: unknown, signal?: AbortSignal) {
  const revision = getAuthRevision()
  return withBrowserAuthCookieLock(async () => {
    if (signal?.aborted || revision !== getAuthRevision() || !isCurrentBrowserSession()) return invalid()
    // Keep a new login/refresh cookie behind this session-revoking response.
    // The UI lease, not the pre-commit revision, validates an early server logout.
    return parseRecoveryCodes((await httpClient<unknown>(path, { ...sensitive, body: JSON.stringify(body), signal })).data)
  })
}
export const mfaApi = {
  verify: (request: { challengeToken: string; code: string }, signal?: AbortSignal) => {
    const revision = getAuthRevision()
    return withBrowserAuthCookieLock(async (): Promise<AuthTokens> => {
      const current = () => !signal?.aborted && revision === getAuthRevision()
      if (!current()) return invalid()
      const result = await httpClient<unknown>(endpoints.auth.mfa.verify, { ...sensitive, isAuthenticationAttempt: true, body: JSON.stringify(request), signal })
      if (!current()) return invalid()
      const data = object(result.data)
      if (typeof data.accessToken !== 'string' || !data.accessToken || data.mfaRequired === true) return invalid()
      const tokens = { accessToken: data.accessToken }
      recordBrowserSession(tokens.accessToken)
      return tokens
    })
  },
  status: async (signal?: AbortSignal) => parseMfaStatus((await httpClient<unknown>(endpoints.auth.mfa.status, { signal })).data),
  enroll: async (currentPassword: string, signal?: AbortSignal) => parseMfaEnrollment((await httpClient<unknown>(endpoints.auth.mfa.enrollment, { ...sensitive, body: JSON.stringify({ currentPassword }), signal })).data),
  confirm: (code: string, signal?: AbortSignal) => updateMfa(endpoints.auth.mfa.confirm, { code }, signal),
  regenerate: (request: { currentPassword: string; code: string }, signal?: AbortSignal) => updateMfa(endpoints.auth.mfa.recoveryCodes, request, signal),
  startReplacement: async (currentPassword: string, signal?: AbortSignal) => parseMfaEnrollment((await httpClient<unknown>(endpoints.auth.mfa.replacement, { ...sensitive, body: JSON.stringify({ currentPassword }), signal })).data),
  confirmReplacement: (code: string, signal?: AbortSignal) => updateMfa(endpoints.auth.mfa.replacementConfirm, { code }, signal),
}

export function mfaErrorKey(error: unknown) {
  const code = error instanceof ApiError ? String(error.code) : ''
  const status = error instanceof ApiError ? error.statusCode : 0
  if (code === 'MfaInvalidCode') return 'invalidCode'
  if (code === 'MfaChallengeInvalid') return 'expired'
  if (code === 'MfaEnrollmentRequired') return 'enrollmentRequired'
  if (code === 'MfaAlreadyEnabled') return 'alreadyEnabled'
  if (code === 'MfaRecoveryAuthorizationInvalid' || code === '1148') return 'recoveryAuthorizationInvalid'
  if (code === 'InvalidCredentials') return 'invalidPassword'
  if (status === 429 || code === 'AccountTemporarilyLocked') return 'rateLimited'
  if (status === 401) return 'sessionExpired'
  if (status === 403) return 'denied'
  return 'failed'
}
