import { clearAuthTokens, getAccessToken, getAuthRevision, hasManualLogoutMarker, isBrowserLogoutForToken, isCurrentBrowserSession, saveAuthTokens, withBrowserAuthCookieLock } from '../auth/tokenStorage'
import type { AuthTokens } from '../auth/tokenStorage'
import { getActiveProfileContext } from '../auth/activeProfileStorage'
import { endpoints } from './endpoints'
import { getCurrentLanguage } from '../i18n/i18n'
import { i18n } from '../i18n/i18n'
import { getUserFromToken } from '../auth/jwt'
import { withRequestDeadline, waitForRequest } from './requestDeadline'
import { requestTimeoutMs, refreshRequestTimeoutMs } from './requestTimeoutPolicy'
import { RequestTimeoutError } from './RequestTimeoutError'

export type ApiResult<T> = {
  success: boolean
  statusCode: number
  message: string
  data: T
  traceId?: string
  errors?: unknown
  code?: string
  reportAccess?: unknown
}

export type ApiErrorDetail = {
  field?: string
  label?: string
  message: string
}

export class ApiError extends Error {
  code?: string
  details: ApiErrorDetail[]
  statusCode: number
  traceId?: string
  reportAccess?: unknown

  constructor(message: string, statusCode: number, details: ApiErrorDetail[] = [], code?: string, traceId?: string, reportAccess?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.statusCode = statusCode
    this.details = details
    this.code = code
    this.traceId = traceId
    this.reportAccess = reportAccess
  }
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api/v1'
const API_PUBLIC_ORIGIN = import.meta.env.VITE_PUBLIC_API_ORIGIN
const AUTH_EXPIRED_NOTIFICATION_THROTTLE_MS = 2000

type RefreshResult = { tokens: AuthTokens | null; revision: number; code?: string }
let pendingRefresh: { revision: number; promise: Promise<RefreshResult | null> } | null = null
let lastAuthExpiredNotificationAt = 0

type RequestOptions = RequestInit & {
  timeoutMs?: number
  sessionEffects?: 'none'
  isAuthenticationAttempt?: boolean
  authErrorMessage?: string
  skipAuthRefresh?: boolean
  suppressAuthExpiredEvent?: boolean
}

export async function httpClient<T>(path: string, init?: RequestOptions): Promise<ApiResult<T>> {
  try { return await withRequestDeadline(init?.signal, requestTimeoutMs(init), signal => executeRequest<T>(path, { ...init, signal })) }
  catch (error) { if (error instanceof RequestTimeoutError) throw new ApiError(i18n.t('ui.http.timeout'), 0, [], 'RequestDeadlineExceeded'); throw error }
}

async function executeRequest<T>(path: string, init: RequestOptions): Promise<ApiResult<T>> {
  const revision = getAuthRevision()
  const response = await sendRequest(path, init)

  if (response.status === 401 && !init?.skipAuthRefresh && !(await isStaffProfileDenial(response, init.signal)) && revision === getAuthRevision()) {
    const refreshed = await refreshAccessToken({ signal: init.signal })
    init.signal?.throwIfAborted()
    if (refreshed) {
      return executeRequest<T>(path, { ...init, skipAuthRefresh: true })
    }
  }

  return parseResponse<T>(response, init, revision)
}

export async function fetchProtectedBlob(pathOrUrl: string, init?: RequestOptions): Promise<Blob> {
  try { return await withRequestDeadline(init?.signal, requestTimeoutMs(init), signal => executeBlobRequest(pathOrUrl, { ...init, signal })) }
  catch (error) { if (error instanceof RequestTimeoutError) throw new ApiError(i18n.t('ui.http.timeout'), 0, [], 'RequestDeadlineExceeded'); throw error }
}

async function executeBlobRequest(pathOrUrl: string, init: RequestOptions): Promise<Blob> {
  const revision = getAuthRevision()
  const response = await sendBlobRequest(pathOrUrl, init)

  if (response.status === 401 && !init?.skipAuthRefresh && !(await isStaffProfileDenial(response, init.signal)) && revision === getAuthRevision()) {
    const refreshed = await refreshAccessToken({ signal: init.signal })
    init.signal?.throwIfAborted()
    if (refreshed) {
      return executeBlobRequest(pathOrUrl, { ...init, skipAuthRefresh: true })
    }
  }

  if (!response.ok) {
    const payload = await response.json().catch(() => null)
    init.signal?.throwIfAborted()
    const result = normalizeApiResult<unknown>(payload, response.status, response.ok)
    const shouldExpire = init?.sessionEffects !== 'none' && (!init?.suppressAuthExpiredEvent || (isStaffProfileInactiveCode(result.code) && !init?.isAuthenticationAttempt))
    throw buildApiError(result, response.status, shouldExpire && revision === getAuthRevision(), init?.authErrorMessage)
  }

  return response.blob()
}

async function sendRequest(path: string, init?: RequestOptions) {
  return sendApiRequest(`${API_BASE_URL}${path}`, init)
}

async function sendBlobRequest(pathOrUrl: string, init?: RequestOptions) {
  return sendApiRequest(resolveApiUrl(pathOrUrl), init)
}

async function sendApiRequest(url: string, init?: RequestOptions) {
  const {
    sessionEffects: _sessionEffects,
    isAuthenticationAttempt: _isAuthenticationAttempt,
    authErrorMessage: _authErrorMessage,
    skipAuthRefresh: _skipAuthRefresh,
    suppressAuthExpiredEvent: _suppressAuthExpiredEvent,
    timeoutMs: _timeoutMs,
    ...requestInit
  } = init ?? {}
  const token = getAccessToken()
  const headers = new Headers(requestInit.headers)
  headers.set('Accept-Language', getCurrentLanguage())
  const isFormData = requestInit.body instanceof FormData

  if (!isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`)

    const activeProfile = getActiveProfileContext()
    if (activeProfile) {
      headers.set('X-Active-Restaurant-Id', activeProfile.restaurantId)
      headers.set('X-Active-Role-Id', activeProfile.roleId)
    }
  }

  const response = await fetch(url, {
    ...requestInit,
    credentials: requestInit.credentials ?? 'include',
    headers,
  })
  requestInit.signal?.throwIfAborted()
  return response
}

function resolveApiUrl(pathOrUrl: string) {
  if (/^https?:\/\//i.test(pathOrUrl)) {
    const url = new URL(pathOrUrl)

    if (!/^https?:\/\//i.test(API_BASE_URL) && url.pathname.startsWith('/api/')) {
      return `${url.pathname}${url.search}`
    }

    return pathOrUrl
  }

  if (pathOrUrl.startsWith('/api/')) {
    return /^https?:\/\//i.test(API_BASE_URL) ? resolveApiRootUrl(pathOrUrl) : pathOrUrl
  }

  return `${API_BASE_URL}${pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`}`
}

function resolveApiRootUrl(path: string) {
  return `${getApiOrigin()}${path}`
}

function getApiOrigin() {
  if (/^https?:\/\//i.test(API_BASE_URL)) {
    return new URL(API_BASE_URL).origin
  }

  if (typeof API_PUBLIC_ORIGIN === 'string' && API_PUBLIC_ORIGIN.trim()) {
    return API_PUBLIC_ORIGIN.trim().replace(/\/$/, '')
  }

  if (typeof window !== 'undefined' && window.location.origin) {
    return window.location.origin
  }

  return ''
}

async function parseResponse<T>(response: Response, init?: RequestOptions, revision = getAuthRevision()): Promise<ApiResult<T>> {
  if (response.status === 204) {
    return {
      success: response.ok,
      statusCode: response.status,
      message: '',
      data: undefined as T,
    }
  }

  const payload = await response.json().catch(() => null)
  init?.signal?.throwIfAborted()
  const result = normalizeApiResult<T>(payload, response.status, response.ok)

  if (!response.ok) {
    const shouldExpire = init?.sessionEffects !== 'none' && (!init?.suppressAuthExpiredEvent || (isStaffProfileInactiveCode(result.code) && !init?.isAuthenticationAttempt))
    throw buildApiError(result, response.status, shouldExpire && revision === getAuthRevision(), init?.authErrorMessage)
  }

  return result
}

export async function refreshAccessToken(options?: { notifyOnFailure?: boolean; signal?: AbortSignal | null }): Promise<AuthTokens | null> {
  options?.signal?.throwIfAborted()
  if (hasManualLogoutMarker()) {
    return null
  }

  const shouldNotify = options?.notifyOnFailure ?? true
  const revision = getAuthRevision()
  if (!pendingRefresh || pendingRefresh.revision !== revision) {
    // Keep the cookie lock until the actual fetch settles, even if its UI waiter times out.
    const request = { revision, promise: withRequestDeadline(undefined, refreshRequestTimeoutMs, signal => withBrowserAuthCookieLock(() => requestRefreshAccessToken(revision, signal), signal)) }
    pendingRefresh = request
    request.promise = request.promise.finally(() => {
      if (pendingRefresh === request) pendingRefresh = null
    })
  }

  let result: RefreshResult | null
  try {
    result = await waitForRequest(pendingRefresh.promise, options?.signal)
  } catch (error) {
    if (options?.signal?.aborted) throw options.signal.reason
    if (revision !== getAuthRevision()) return null
    if (error instanceof RequestTimeoutError) throw new ApiError(i18n.t('ui.http.refreshTimeout'), 0, [], 'RefreshDeadlineExceeded')
    throw error
  }

  // A response from an earlier login must not mutate or expire the current one.
  if (!result || result.revision !== getAuthRevision()) return null

  if (!result.tokens && isStaffProfileInactiveCode(result.code)) {
    const message = i18n.t('ui.staffAccess.inactive')
    if (shouldNotify && !hasManualLogoutMarker()) notifyAuthExpired(message)
    throw new ApiError(message, 401, [], result.code)
  }

  if (!result.tokens && shouldNotify && !hasManualLogoutMarker()) {
    notifyAuthExpiredOnce('Sessiya etibarsızdır və ya hesabınız deaktiv edilib. Zəhmət olmasa yenidən daxil olun.')
  }

  return result.tokens
}

async function requestRefreshAccessToken(revision: number, signal: AbortSignal): Promise<RefreshResult | null> {
  signal.throwIfAborted()
  if (revision !== getAuthRevision() || hasManualLogoutMarker() || (getAccessToken() && !isCurrentBrowserSession())) return null
  const ownerId = getUserFromToken(getAccessToken())?.userId
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${endpoints.auth.refresh}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept-Language': getCurrentLanguage(),
      },
      credentials: 'include',
      signal,
    })
  } catch (error) {
    if (signal.aborted) throw signal.reason
    if (revision !== getAuthRevision()) return null
    throw new ApiError(i18n.t('ui.http.network'), 0)
  }

  if (signal.aborted || revision !== getAuthRevision() || hasManualLogoutMarker()) return null

  if (response.status === 401 || response.status === 403) {
    const payload = await response.json().catch(() => null)
    if (signal.aborted || revision !== getAuthRevision() || hasManualLogoutMarker()) return null
    const result = normalizeApiResult<unknown>(payload, response.status, false)
    clearAuthTokens()
    return { tokens: null, revision: getAuthRevision(), code: result.code }
  }

  if (!response.ok) {
    throw new ApiError(i18n.t('ui.http.refreshFailed'), response.status)
  }

  const payload = await response.json().catch(() => null)
  if (signal.aborted || revision !== getAuthRevision() || hasManualLogoutMarker()) return null
  const result = normalizeApiResult<{ accessToken: string }>(payload, response.status, response.ok)

  if (!result.data?.accessToken) {
    throw new ApiError(i18n.t('ui.http.incompleteSession'), response.status)
  }

  // A refresh authorized before another tab's logout must not restore that old session.
  if (isBrowserLogoutForToken(result.data.accessToken)) return null
  if (ownerId && getUserFromToken(result.data.accessToken)?.userId !== ownerId) return null
  if (!saveAuthTokens(result.data)) return null
  return { tokens: result.data, revision: getAuthRevision() }
}

export function normalizeCaughtApiError(error: unknown, fallbackMessage = i18n.t('ui.http.requestFailed')) {
  if (error instanceof ApiError) {
    const details =
      error.details.length === 0 && error.statusCode >= 500 && error.traceId
        ? [{ label: i18n.t('ui.http.traceId'), message: error.traceId }]
        : error.details

    return {
      message: error.message,
      details,
      traceId: error.traceId,
      statusCode: error.statusCode,
    }
  }

  if (error instanceof Error) {
    return {
      message: translateMessage(error.message) || fallbackMessage,
      details: [] as ApiErrorDetail[],
      traceId: undefined,
      statusCode: undefined,
    }
  }

  return {
    message: fallbackMessage,
    details: [] as ApiErrorDetail[],
    traceId: undefined,
    statusCode: undefined,
  }
}

export function isStaffProfileInactiveCode(code: string | undefined) {
  return code === 'StaffProfileInactive' || String(code) === '1141'
}

export function isStaffProfileInactiveError(error: unknown): error is ApiError {
  return error instanceof ApiError && isStaffProfileInactiveCode(error.code)
}

async function isStaffProfileDenial(response: Response, signal?: AbortSignal | null) {
  const payload = await response.clone().json().catch(() => null)
  signal?.throwIfAborted()
  return isStaffProfileInactiveCode(normalizeApiResult<unknown>(payload, response.status, false).code)
}

function buildApiError(result: ApiResult<unknown>, statusCode: number, shouldNotifyAuthExpired = true, authErrorMessage?: string) {
  const details = extractErrorDetails(result.errors)
  const message = resolveApiErrorMessage(result, statusCode, details, authErrorMessage)

  if ((statusCode === 401 || isStaffProfileInactiveCode(result.code)) && shouldNotifyAuthExpired) {
    clearAuthTokens()
    notifyAuthExpired(message)
  }

  const reportAccess = statusCode === 400 && ['PackageReportPeriodsSeparated', '5214'].includes(String(result.code)) ? result.reportAccess : undefined
  return new ApiError(message, statusCode, details, result.code, result.traceId, reportAccess)
}

function resolveApiErrorMessage(result: ApiResult<unknown>, statusCode: number, details: ApiErrorDetail[], authErrorMessage?: string) {
  if (result.code === 'InventoryStockReserved' || String(result.code) === '5124') return i18n.t('ui.stockReservation.stockReserved')
  if (!result.message?.trim() && (result.code === 'KitchenOrderStockInsufficient' || String(result.code) === '5107')) return i18n.t('ui.stockReservation.insufficient')
  if (!result.message?.trim() && (result.code === 'KitchenOrderRecipeInvalid' || String(result.code) === '5106')) return i18n.t('ui.stockReservation.recipeInvalid')
  if (isStaffProfileInactiveCode(result.code)) return i18n.t('ui.staffAccess.inactive')
  if (result.code === 'StaffAccountInactive' || result.code === '1140') return i18n.t('ui.profiles.accountInactive')
  if (result.code === 'EmailChangeRequiresVerification') return i18n.t('ui.emailChange.requiresVerification')
  if (details.length > 0) {
    return result.message?.trim() || i18n.t('ui.http.validation')
  }

  if (statusCode === 401 && authErrorMessage) {
    return authErrorMessage
  }

  if (result.code) {
    return result.message?.trim() || translateErrorCode(result.code) || statusMessage(statusCode)
  }

  if (result.message) {
    return translateMessage(result.message)
  }

  return statusMessage(statusCode)
}

function extractErrorDetails(errors: unknown): ApiErrorDetail[] {
  if (!errors) {
    return []
  }

  if (Array.isArray(errors)) {
    return errors
      .map<ApiErrorDetail | null>((error) => {
        if (typeof error === 'string') {
          return { message: translateMessage(error) }
        }

        if (error && typeof error === 'object' && 'message' in error) {
          const rawField = 'field' in error ? String((error as { field?: unknown }).field ?? '') : ''
          return {
            field: rawField || undefined,
            label: rawField ? fieldLabel(rawField) : undefined,
            message: translateMessage(String((error as { message?: unknown }).message ?? '')),
          }
        }

        return null
      })
      .filter((detail): detail is ApiErrorDetail => Boolean(detail))
  }

  if (typeof errors === 'object') {
    return Object.entries(errors as Record<string, unknown>).flatMap(([field, value]) => {
      const values = Array.isArray(value) ? value : [value]
      return values
        .map((item) => String(item ?? ''))
        .filter(Boolean)
        .map((message) => ({
          field,
          label: fieldLabel(field),
          message: translateMessage(message),
        }))
    })
  }

  return []
}

function normalizeApiResult<T>(payload: unknown, statusCode: number, success: boolean): ApiResult<T> {
  if (payload && typeof payload === 'object' && 'data' in payload) {
    return payload as ApiResult<T>
  }

  const message = payload && typeof payload === 'object' && 'message' in payload ? String((payload as { message?: string }).message ?? '') : ''

  return {
    success,
    statusCode,
    message,
    data: payload as T,
    code: payload && typeof payload === 'object' && 'code' in payload ? String((payload as { code?: string }).code ?? '') : undefined,
    traceId:
      payload && typeof payload === 'object' && 'traceId' in payload ? String((payload as { traceId?: string }).traceId ?? '') : undefined,
    errors: payload && typeof payload === 'object' && 'errors' in payload ? (payload as { errors?: unknown }).errors : undefined,
    reportAccess: payload && typeof payload === 'object' && 'reportAccess' in payload ? payload.reportAccess : undefined,
  }
}

function translateErrorCode(code: string) {
  if (getCurrentLanguage() !== 'az') return undefined
  const normalized = code.trim()
  const messages: Record<string, string> = {
    ActiveStaffAssignmentNotFound: 'Aktiv əməkdaş tapılmadı.',
    BranchAlreadyExistsInRestaurantGroup: 'Bu restoranda eyni adlı filial artıq mövcuddur.',
    CannotDeactivateOwnAccount: 'Öz hesabınızı deaktiv edə bilməzsiniz.',
    CategoryIsEmpty: 'Bu restoran üçün aktiv kateqoriya yoxdur. Menyu elementi əlavə etmək üçün əvvəl kateqoriya yaradın.',
    CategoryNotFound: 'Seçilmiş kateqoriya tapılmadı. Kateqoriyanı yenidən seçin və ya əvvəl aktiv kateqoriya yaradın.',
    CategoryDoesNotBelongToRestaurant: 'Seçilmiş kateqoriya bu restorana aid deyil.',
    CategoryNameAlreadyExists: 'Bu adda kateqoriya artıq mövcuddur.',
    FileContentTypeMismatch: 'Faylın məzmunu seçilən fayl formatı ilə uyğun deyil.',
    FileExtensionMismatch: 'Faylın uzantısı seçilən fayl formatı ilə uyğun deyil.',
    FileNotFoundOrAlreadyAttached: 'Seçilmiş fayl tapılmadı və ya artıq istifadə olunub.',
    FileTooLarge: 'Fayl çox böyükdür. Daha kiçik fayl seçin.',
    UnsupportedFileType: 'Bu fayl formatı dəstəklənmir.',
    InvalidCredentials: 'Email və ya şifrə yanlışdır.',
    InvalidItemId: 'Menyu elementi seçimi düzgün deyil.',
    InvalidRestaurantId: 'Restoran seçimi düzgün deyil.',
    InvalidRoleId: 'Rol seçimi düzgün deyil.',
    ItemAlreadyExistsInCategory: 'Bu kateqoriyada eyni adlı menyu elementi artıq mövcuddur.',
    ItemNotFound: 'Menyu elementi tapılmadı. Siyahını yeniləyib yenidən yoxlayın.',
    RestaurantActiveContractRequired: 'Bu restoranın aktiv müqaviləsi yoxdur. Əvvəl müqaviləni aktivləşdirin, sonra əməliyyatı icra edin.',
    RestaurantAlreadyHasActiveContract: 'Bu restoranın aktiv müqaviləsi var. Yeni müqavilə yaratmaq üçün əvvəl cari müqaviləni dayandırın.',
    RestaurantAlreadyHasActiveOwner: 'Bu restoran üçün artıq aktiv sahibkar təyin edilib.',
    RestaurantOwnerNotAssigned: 'Restorana aktiv sahibkar təyin edilməyib. Müqaviləni təsdiqə göndərmək üçün əvvəl restoran sahibkarı əlavə edin.',
    RestaurantEmailAlreadyExists: 'Bu email ilə restoran artıq mövcuddur.',
    RestaurantGroupInactive: 'Seçilmiş restoran qrupu aktiv deyil.',
    RestaurantGroupNameAlreadyExists: 'Bu adda restoran qrupu artıq mövcuddur.',
    RestaurantGroupRequired: 'Restoran qrupu seçilməlidir.',
    RestaurantNameAlreadyExists: 'Bu adda restoran artıq mövcuddur.',
    RestaurantPhoneAlreadyExists: 'Bu telefonla restoran artıq mövcuddur.',
    RestaurantScopedRoleRequiresAssignment: 'Bu rol üçün aktiv restoran təyinatı olmalıdır.',
    RoleAlreadyAssigned: 'Bu istifadəçiyə həmin rol artıq verilib.',
    StaffAssignmentNotFound: 'Əməkdaş təyinatı tapılmadı.',
    StaffNotFound: 'Əməkdaş tapılmadı.',
    CustomerAlreadyHasReservationToday: 'Bu gün bu restoran üçün artıq aktiv rezervasiyanız var. Başqa tarix seçin.',
    ReservationTimeAlreadyPassed: 'Rezervasiyanın vaxtı keçdiyi üçün ödəniş təsdiqlənə bilməz.',
    TableAlreadyExists: 'Bu nömrəli masa artıq mövcuddur.',
    TableNameAlreadyExists: 'Bu adda masa artıq mövcuddur.',
    UserEmailAlreadyExists: 'Bu email ilə istifadəçi artıq mövcuddur.',
    UserPhoneAlreadyExists: 'Bu telefon nömrəsi ilə istifadəçi artıq mövcuddur.',
    UserAlreadyExists: 'Bu email və ya telefon nömrəsi ilə istifadəçi artıq mövcuddur.',
    PeopleCountMoreThanTableCapacity: 'Bu masa seçdiyiniz qonaq sayı üçün kifayət qədər böyük deyil.',
    TableAlreadyReserved: 'Bu masa artıq doludur. Başqa masa seçin.',
    TableNotBelongToRestaurant: 'Seçdiyiniz masa bu restorana aid deyil. Başqa masa seçin.',
    RestaurantClosedForReservation: 'Seçdiyiniz tarix və saatda restoran bağlıdır. Başqa vaxt seçin.',
    ReservationNotFound: 'Rezervasiya tapılmadı. Səhifəni yeniləyib yenidən yoxlayın.',
    OrderCannotMarkServed: 'Sifariş hazır olmadığı və ya artıq təqdim edildiyi üçün bu əməliyyat mümkün deyil. Sifarişi yeniləyin.',
    PaymentsUnavailable: 'Onlayn ödəniş hazırda aktiv deyil.',
    PaymentSimulationUnavailable: 'Test ödənişi bu mühitdə aktiv deyil.',
    ManualPaymentRetired: 'Rekvizit və çek göndərmə addımları bağlanıb. Ödəniş səhifəsindən istifadə edin.',
    PaymentNotFound: 'Ödəniş tapılmadı. Vəziyyəti yenidən yoxlayın.',
    PaymentTransitionNotAllowed: 'Bu mərhələdə ödəniş əməliyyatı mümkün deyil. Vəziyyəti yeniləyin.',
    PaymentProviderMismatch: 'Ödənişin provayderi uyğun deyil. Dəstək ilə əlaqə saxlayın.',
    PaymentRequestKeyRequired: 'Ödəniş cəhdi təsdiqlənmədi. Yenidən yoxlayın.',
    PaymentRequestKeyConflict: 'Bu ödəniş açarı başqa cəhdə aiddir. Vəziyyəti yeniləyin.',
    SessionBillUnpaid: 'Masa hesabı tam ödənilməyib. Sessiyanı bağlamazdan əvvəl qalıq məbləği yoxlayın.',
    SessionBillOrdersUnserved: 'Masa sifarişləri hələ təqdim edilməyib. Hesablaşmadan əvvəl sifarişləri tamamlayın.',
    SessionBillPaymentPending: 'Bu masa üçün ödəniş hələ gözləmədədir. Vəziyyətini yeniləyin.',
  }

  return messages[normalized]
}

function fieldLabel(field: string) {
  const normalized = field.replace(/Request\.|Command\./gi, '')
  const labels: Record<string, string> = {
    BasePrice: 'Qiymət',
    BranchName: 'Filial adı',
    CancellationWindowMinutes: 'Ləğv müddəti',
    CategoryId: 'Kateqoriya',
    CommissionPercent: 'Komissiya faizi',
    Description: 'Tərkib',
    Email: 'Email',
    EndDate: 'Bitmə tarixi',
    File: 'Fayl',
    FileId: 'Fayl',
    FileIds: 'Fayllar',
    Location: 'Məkan',
    LowStockThreshold: 'Limit',
    Name: 'Ad',
    Password: 'Parol',
    PaymentPolicyId: 'Ödəniş qaydası',
    Phone: 'Telefon',
    Quantity: 'Miqdar',
    QuantityOnHand: 'Miqdar',
    RestaurantGroupId: 'Restoran qrupu',
    RestaurantGroupName: 'Restoran qrupu',
    RestaurantId: 'Restoran',
    RoleId: 'Rol',
    SortOrder: 'Sıra',
    StaffSettlementPeriod: 'Hesablaşma dövrü',
    StartDate: 'Başlama tarixi',
    StatusId: 'Status',
    Surname: 'Soyad',
    TableNo: 'Masa nömrəsi',
    UnitId: 'Ölçü vahidi',
  }

  return labels[normalized] ?? normalized
}

function translateMessage(message: string) {
  const normalized = message.trim()
  const lower = normalized.toLowerCase()
  if (getCurrentLanguage() !== 'az') return normalized
  const messages: Record<string, string> = {
    'request failed with status 400': 'Məlumatları yoxlayın və yenidən cəhd edin.',
    'request failed with status 401': 'Sessiya bitib. Zəhmət olmasa yenidən daxil olun.',
    'request failed with status 429': 'Çox sayda cəhd edildi. Bir az sonra yenidən yoxlayın.',
    'request failed with status 403': 'Bu əməliyyatı icra etmək üçün icazəniz yoxdur.',
    'request failed with status 404': 'Axtarılan məlumat tapılmadı.',
    'request failed with status 409': 'Bu əməliyyat hazırda mümkün deyil. Məlumatları yeniləyib yenidən cəhd edin.',
    'request failed with status 413': 'Fayl çox böyükdür. Maksimum icazə verilən ölçüdə fayl seçin.',
    'request failed with status 500': 'Xidmət müvəqqəti əlçatan deyil. Bir az sonra yenidən cəhd edin.',
    'hesabınız deaktiv edilib. sistemə girişiniz dayandırıldı.': 'Hesabınız deaktiv edilib. Sistemə girişiniz dayandırıldı.',
    'only platform admin can manage restaurant owner accounts.': 'Yalnız platform administratoru sahibkar hesablarını idarə edə bilər.',
    'restaurant already has an active owner.': 'Bu restoran üçün artıq aktiv sahibkar təyin edilib.',
    'restaurant already has an active contract. terminate or expire the current contract before creating a new one.': 'Bu restoranın aktiv müqaviləsi var. Yeni müqavilə yaratmaq üçün əvvəl cari müqaviləni dayandırın.',
    'restaurant owner is not assigned.': 'Restorana aktiv sahibkar təyin edilməyib. Müqaviləni təsdiqə göndərmək üçün əvvəl restoran sahibkarı əlavə edin.',
    'restaurant-scoped role requires an active restaurant assignment.': 'Bu rol üçün aktiv restoran təyinatı olmalıdır.',
    'table with the same number already exists.': 'Bu nömrəli masa artıq mövcuddur.',
    'table already exists.': 'Bu nömrəli masa artıq mövcuddur.',
    'category already exists.': 'Bu adda kateqoriya artıq mövcuddur.',
    'restaurant already exists.': 'Bu restoran artıq mövcuddur.',
    'user with this email already exists': 'Bu email ilə istifadəçi artıq mövcuddur.',
    'user with this email already exists.': 'Bu email ilə istifadəçi artıq mövcuddur.',
    'user with this phone already exists': 'Bu telefon nömrəsi ilə istifadəçi artıq mövcuddur.',
    'user with this phone already exists.': 'Bu telefon nömrəsi ilə istifadəçi artıq mövcuddur.',
    'email or phone already used': 'Email və ya telefon nömrəsi artıq istifadə olunub.',
    'email or phone already used.': 'Email və ya telefon nömrəsi artıq istifadə olunub.',
    'file content does not match the declared mime type.': 'Faylın məzmunu seçilən fayl formatı ilə uyğun deyil.',
    'file extension does not match the allowed mime type.': 'Faylın uzantısı seçilən fayl formatı ilə uyğun deyil.',
    'unsupported file type.': 'Bu fayl formatı dəstəklənmir.',
    'business rule violation': 'Bu əməliyyat mövcud qaydalara uyğun deyil.',
    'validation failed': 'Form məlumatlarında səhv var.',
    'reservation time must be in the future.': 'Gəliş vaxtı keçmişdə ola bilməz. Gələcək tarix və saat seçin.',
    'rezervasiya vaxtı gələcək tarix olmalıdır.': 'Gəliş vaxtı keçmişdə ola bilməz. Gələcək tarix və saat seçin.',
    'seçilən masa artıq rezerv edilib. başqa masa seçin.': 'Bu masa artıq doludur. Başqa masa seçin.',
    'restoran seçilən tarix və saatda açıq deyil.': 'Seçdiyiniz tarix və saatda restoran bağlıdır. Başqa vaxt seçin.',
    'rezervasiya tapılmadı.': 'Rezervasiya tapılmadı. Səhifəni yeniləyib yenidən yoxlayın.',
  }

  if (messages[lower]) {
    return messages[lower]
  }

  const businessMessage = lower.replace(/^business rule violation[:\s-]*/i, '').trim()
  if (businessMessage && businessMessage !== lower) {
    return translateMessage(businessMessage)
  }

  if (lower.includes('email') && lower.includes('already')) {
    return 'Bu email artıq istifadə olunub.'
  }

  if (lower.includes('phone') && lower.includes('already')) {
    return 'Bu telefon nömrəsi artıq istifadə olunub.'
  }

  if ((lower.includes('table') || lower.includes('masa')) && lower.includes('already')) {
    return 'Bu masa artıq mövcuddur.'
  }

  if ((lower.includes('category') || lower.includes('kateqoriya')) && lower.includes('already')) {
    return 'Bu kateqoriya artıq mövcuddur.'
  }

  if ((lower.includes('restaurant') || lower.includes('restoran')) && lower.includes('already')) {
    return 'Bu restoran məlumatı artıq mövcuddur.'
  }

  return normalized
}

function statusMessage(statusCode: number) {
  const key = [400, 401, 403, 404, 409, 413, 429].includes(statusCode)
    ? `ui.http.status${statusCode}` : statusCode >= 500 ? 'ui.http.status500' : 'ui.http.other'
  return i18n.t(key, { statusCode })
}

function notifyAuthExpired(message?: string) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ecafe:auth-expired', { detail: { message } }))
  }
}

function notifyAuthExpiredOnce(message?: string) {
  const now = Date.now()

  if (now - lastAuthExpiredNotificationAt < AUTH_EXPIRED_NOTIFICATION_THROTTLE_MS) {
    return
  }

  lastAuthExpiredNotificationAt = now
  notifyAuthExpired(message)
}

export { API_BASE_URL, getApiOrigin }
