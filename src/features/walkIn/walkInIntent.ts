import type { OpenWalkInRequest, WaiterTableSessionResponse, WalkInTableOptionResponse } from '../../shared/api/ecafeApi'
import { ApiError } from '../../shared/api/httpClient'
import { decodeJwtPayload } from '../../shared/auth/jwt'
import { getAccessToken } from '../../shared/auth/tokenStorage'

export const walkInSessionStatus = { open: 7001, closed: 7002 } as const
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function walkInStorageKey(userId: string, restaurantId: string) {
  const claims = decodeJwtPayload(getAccessToken() || '')
  return claims?.userId != null && String(claims.userId) === userId && typeof claims.sessionId === 'string' && claims.sessionId.length > 0 && claims.sessionId.length <= 256
    ? `ecafe.walkIn.v1:${userId}:${restaurantId}:${claims.sessionId}:${String(claims.sessionVersion || '')}` : null
}

export function parseWalkInIntent(raw: string | null): OpenWalkInRequest | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as OpenWalkInRequest
    if (!value || !uuid.test(value.requestId) || !Number.isSafeInteger(value.tableId) || value.tableId <= 0 || !Number.isSafeInteger(value.peopleCount) || value.peopleCount <= 0 || value.peopleCount > 100 || typeof value.customerConsent !== 'boolean' || typeof value.expectedMustVacateAt !== 'string' || !Number.isFinite(Date.parse(value.expectedMustVacateAt)) || !/(Z|[+-]\d{2}:\d{2})$/i.test(value.expectedMustVacateAt)) return null
    return { requestId: value.requestId, tableId: value.tableId, peopleCount: value.peopleCount, expectedMustVacateAt: value.expectedMustVacateAt, customerConsent: value.customerConsent }
  } catch { return null }
}

export function readWalkInIntent(key: string | null) {
  if (!key) return null
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(key) || 'null')
    return parseWalkInIntent(JSON.stringify(saved?.request || saved))
  } catch { return null }
}

export function readWalkInTimeZone(key: string | null, requestId: string | undefined) {
  if (!key || !requestId) return undefined
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(key) || 'null')
    if (saved?.request?.requestId !== requestId || typeof saved.timeZone !== 'string' || saved.timeZone.length > 128) return undefined
    new Intl.DateTimeFormat('en', { timeZone: saved.timeZone })
    return saved.timeZone as string
  } catch { return undefined }
}

export function saveWalkInIntent(key: string | null, request: OpenWalkInRequest, timeZone?: string) {
  if (key) window.sessionStorage.setItem(key, JSON.stringify({ request, timeZone }))
}

export function clearWalkInIntent(key: string | null) {
  try { if (key) window.sessionStorage.removeItem(key) } catch { /* Memory state can still finish the current operation. */ }
}

export function createWalkInIntent(table: WalkInTableOptionResponse, peopleCount: number, customerConsent: boolean): OpenWalkInRequest {
  return { requestId: crypto.randomUUID(), tableId: table.tableId, peopleCount, expectedMustVacateAt: table.mustVacateAt, customerConsent }
}

export function matchesWalkInSession(session: WaiterTableSessionResponse, restaurantId: string, request: OpenWalkInRequest) {
  // A replay can include an earlier deadline agreed through the separate schedule-change flow.
  return Number.isSafeInteger(session.id) && session.id > 0 && session.restaurantId === Number(restaurantId) && session.tableId === request.tableId && session.reservationId === null && session.peopleCount === request.peopleCount && Number.isFinite(Date.parse(session.mustVacateAt || '')) && Date.parse(session.mustVacateAt!) <= Date.parse(request.expectedMustVacateAt) && [walkInSessionStatus.open, walkInSessionStatus.closed].includes(session.statusId as 7001 | 7002)
}

export function walkInErrorKey(error: unknown) {
  if (!(error instanceof ApiError)) return null
  const keys: Record<string, string> = { WalkInRequestInvalid: 'requestInvalid', '5125': 'requestInvalid', WalkInRequestConflict: 'conflict', '5126': 'conflict', WalkInTermsChanged: 'termsChanged', '5127': 'termsChanged', WalkInConsentRequired: 'consentRequired', '5128': 'consentRequired', TableAlreadyReserved: 'tableTaken', '5018': 'tableTaken' }
  return keys[String(error.code)] || null
}
