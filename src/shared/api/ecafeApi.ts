import {
  contracts,
  getAdminRows,
  getRestaurant,
  menuCategories,
  menuItems,
  orders,
  payments,
  reservations,
  restaurants,
  settlements,
  staff,
  tables,
} from '../../entities/mockData'
import type { ContractQuoteRequest } from '../../features/packageCatalog/ContractQuoteRequest'
import { parseContractPricing } from '../../features/packageCatalog/packageMoney'
import type {
  AdminModuleKey,
  AdminRow,
  AuditLogEntry,
  InventoryItem,
  InventoryMovement,
  LookupItem,
  NotificationItem,
  OutboxMessage,
  Recipe,
  RestaurantContract,
  RestaurantGroup,
  Table,
  UserSession,
  UserProfile,
  RestaurantWorkingHour,
  WorkflowAction,
} from '../../entities/types'
import { endpoints, type KitchenProgressAction } from './endpoints'
import { workingHoursRequest } from '../lib/workingHours'
import { ApiError, fetchProtectedBlob, getApiOrigin, httpClient } from './httpClient'
import { i18n } from '../i18n/i18n'
import { getAuthRevision, isCurrentBrowserSession, recordBrowserSession, withBrowserAuthCookieLock } from '../auth/tokenStorage'
import type { ContentEntityType, ContentTranslationResponse, TranslationPayload } from '../i18n/contentTranslations'

import {
  categoryRow,
  contractRow,
  mapCategory,
  mapContract,
  mapMenuItem,
  mapRestaurant,
  mapStaff,
  mapTable,
  menuRow,
  restaurantRow,
  staffRow,
  tableRow,
} from './mappers'
import type { AnyRecord, PaginatedResponse } from './responseUtils'
import { asArray, asPaginated, bool, num, str } from './responseUtils'
import { parseMfaChallenge, type LoginResponse } from './mfaApi'

export type LocalizationEntry = { key: string; az: string; en: string; ru: string }
export type LocalizationDraftResponse = { revision: number; publishedVersion: string | null; entries: LocalizationEntry[] }
export type LocalizationReleaseResponse = {
  id: number
  revision: number
  createdAt: string
  createdByUserId: number
  sourceReleaseId: number | null
}

type LoginRequest = {
  email: string
  password: string
}

type ForgotPasswordRequest = {
  email: string
}

type ResetPasswordRequest = {
  token: string
  password: string
  confirmPassword: string
}

type RegisterRequest = {
  name: string
  surname: string
  email: string
  phone: string
  password: string
}

type AuthResponse = {
  accessToken: string
  refreshToken?: string
}

type ContractRecord = {
  contract: RestaurantContract
  restaurantName: string
}

type ContractRecordQuery = {
  dateFrom?: string
  dateTo?: string
  expiringInDays?: string
  pageNumber?: number
  pageSize?: number
  restaurantId?: string
  search?: string
  statusId?: string
}

type UpdateContractRequest = {
  startDate: string
  endDate?: string | null
  amount: number
  commissionPercent?: number | null
  staffSettlementPeriod?: number | null
  expiryReminderDaysBefore: number
  paymentPolicyId: number
  expectedTotal?: number
  panoramaCaptureFee?: number
  packageVersionId?: number
  panoramaAgreed?: boolean
}

type CreateContractRequest = UpdateContractRequest & {
  packageVersionId: number
  floorPlanIncluded?: boolean
  panoramaAgreed?: boolean
}

type ApproveContractRequest = {
  hasAcceptedContractTerms: boolean
  acceptanceText: string
}

type WorkflowActionRequest = {
  action: WorkflowAction
  body?: unknown
}

type WorkflowMultipartActionRequest = {
  action: WorkflowAction
  formData: FormData
}

function normalizeWorkflowActionEndpoint(endpoint: string) {
  const trimmedEndpoint = endpoint.trim()

  if (!trimmedEndpoint) {
    return ''
  }

  if (/^https?:\/\//i.test(trimmedEndpoint)) {
    const url = new URL(trimmedEndpoint)
    return normalizeWorkflowActionEndpoint(`${url.pathname}${url.search}`)
  }

  if (trimmedEndpoint.startsWith('/api/v1/')) {
    return trimmedEndpoint.slice('/api/v1'.length)
  }

  return trimmedEndpoint.startsWith('/') ? trimmedEndpoint : `/${trimmedEndpoint}`
}

type CreateRestaurantGroupRequest = {
  name: string
  legalName?: string
  email?: string
}

type CreateRestaurantRequest = {
  location: string
  latitude?: number | null
  longitude?: number | null
  placeId?: string | null
  phone: string
  restaurantGroupId?: string
  restaurantGroupName?: string
  restaurantGroupLegalName?: string
  restaurantGroupEmail?: string
  branchName?: string
  cancellationWindowMinutes: number
  reservationPreBlockMinutes: number
  tableTurnoverBufferMinutes: number
  noShowGraceMinutes: number
  paymentHoldMinutes: number
  restaurantResponseMinutes: number
  serviceFeePercent: number
  staffSettlementPeriod: number
  timeZone?: string
  workingHours?: RestaurantWorkingHour[]
  defaultWaiterTableLimit?: number | null
  owner?: {
    id?: string | number | null
    searchText?: string | null
    email?: string | null
    phone?: string | null
    firstName?: string | null
    lastName?: string | null
  }
  fileIds?: number[]
}

type UpdateRestaurantRequest = Omit<CreateRestaurantRequest, 'serviceFeePercent' | 'staffSettlementPeriod'> &
  Partial<Pick<CreateRestaurantRequest, 'serviceFeePercent' | 'staffSettlementPeriod'>> & {
    reportDayStartHour?: number
    expectedReportDayVersion?: string
  }

export type GeocodeAddressResponse = {
  displayName: string
  latitude: number
  longitude: number
  placeId?: string | null
  timeZone?: string | null
}

type CreateStaffRequest = {
  name: string
  surname: string
  email: string
  phone: string
  isActive: boolean
  restaurantId: string
  roleId: number
  fileId?: number | null
  serviceFeePercent?: number | null
  maxActiveTableCount?: number | null
}

type UpdateStaffRequest = Omit<CreateStaffRequest, 'restaurantId' | 'roleId'>

type CreateTableRequest = {
  tableNo: string
  name: string
  capacity: number
  translations?: TranslationPayload[]
}

type UpdateTableRequest = CreateTableRequest & {
  isActive: boolean
}

export type TableAvailabilityResponse = {
  reservedAt: string
  reservationArrivalCutoffAt?: string | null
  isReservationArrivalAllowed?: boolean
  depositAmount?: number
  reservationPreBlockMinutes: number
  tableTurnoverBufferMinutes: number
  restaurantTimeZone?: string
  messageCode: string
  message: string
  isRestaurantOpen: boolean
  hasAvailableTable: boolean
  availableCount: number
  tables: Table[]
}

export type CreateReservationRequest = {
  tableId: string
  reservedAt: string
  peopleCount: number
  note?: string
  acceptsLimitedSeating?: boolean
  expectedDepositAmount?: number
}

export type ReservationRefundRequestInfo = {
  amount: number
  currencyCode: string
  message: string
}

export type ReservationResponse = {
  id: number
  restaurantId: number
  tableId: number
  reservedAt: string
  reservationArrivalCutoffAt?: string | null
  noShowDeadlineAt: string
  timeZone?: string | null
  mustVacateAt?: string | null
  peopleCount: number
  statusId: number
  status: string
  workflowFlowCode: string
  depositAmount: number
  isRefundEligible: boolean
  refundRequest?: ReservationRefundRequestInfo | null
  holdExpiresAt?: string | null
  restaurantResponseExpiresAt?: string | null
  cancellationDeadline?: string | null
  refundCancellationDeadlineAt?: string | null
  hasConfirmedDeposit: boolean
  canCancelWithRefund: boolean
  expectedArrivalAt?: string | null
  arrivalDecisionExpiresAt?: string | null
  arrivedAt?: string | null
  seatedAt?: string | null
  tableSessionId: number | null
  requiresSessionCloseReview: boolean
  sessionCloseReviewDueAt: string | null
  sessionCloseReviewConfirmedAt: string | null
  canCompleteSession: boolean
  waiting?: ReservationWaitingInfo | null
  requiresReceptionReview: boolean
  departureReason?: 1 | 2 | null
  restaurantName?: string | null
  tableName?: string | null
  customerName?: string | null
}

export type ReservationServiceItemResponse = {
  id: number
  restaurantId: number
  tableId: number
  tableName: string
  customerName: string
  peopleCount: number
  statusId: number
  reservedAt: string
  timeZone?: string | null
  noShowDeadlineAt: string
  mustVacateAt: string | null
  arrivedAt: string | null
  seatedAt: string | null
  tableSessionId: number | null
  requiresSessionCloseReview: boolean
  sessionCloseReviewDueAt: string | null
  sessionCloseReviewConfirmedAt: string | null
  canCompleteSession: boolean
  waitingSinceAt: string | null
  waitingMinutes: number
  serviceDelayMinutes: number
  isWaitingOverdue: boolean
  requiresReceptionReview: boolean
}

export type WaiterTableSessionResponse = {
  id: number
  restaurantId: number
  tableId: number
  tableNo: number
  tableName: string | null
  tableCapacity: number
  statusId: number
  reservationId: number | null
  customerName: string | null
  peopleCount: number | null
  openedAt: string
  mustVacateAt: string | null
  requiresCloseReview: boolean
  closeReviewDueAt: string | null
  closeReviewConfirmedAt: string | null
  timeZone: string
  readyOrderCount: number
  unsentOrderCount: number
  canCreateOrders?: boolean
}

export type WaiterReadyOrderResponse = {
  order: SessionOrderResponse
  tableName: string | null
  tableNo: number
  timeZone: string
  readyAt: string
}

export type WalkInTableOptionResponse = {
  tableId: number
  tableNo: number
  tableName: string | null
  capacity: number
  mustVacateAt: string
  timeZone: string
}

export type OpenWalkInRequest = {
  requestId: string
  tableId: number
  peopleCount: number
  expectedMustVacateAt: string
  customerConsent: boolean
}

export type CreateSessionOrderRequest = {
  note?: string
  items: { itemId: number; quantity: number; note?: string; expectedUnitPrice: number }[]
}

export type OrderCancellationRequestResponse = {
  id: number
  statusId: number
  reason: string
  requestedAt: string
  forwardedAt: string | null
  resolvedAt: string | null
  decisionReason: string | null
  ingredientsUnused: boolean | null
  stockReturnMode: StockReturnMode | null
  stockReturnedAt: string | null
  items?: { orderItemId: number; quantity: number; name: string }[] | null
}

export type CancelOrderItemsRequest = {
  requestId: string
  reason: string
  items: { orderItemId: number; quantity: number }[]
}

export type StockReturnMode = 1 | 2 | 3
export type StockReturnEntry = { inventoryItemId: number; returnQuantity: string }
export type CancellationStockReturnSelection = { mode: StockReturnMode; stockReturns: StockReturnEntry[] }
export type KitchenStockReturnIngredient = {
  inventoryItemId: number
  name: string
  unitId: number
  unitName: string
  unitCode: string
  consumedQuantity: string
}
export type KitchenStockReturnPreview = { orderId: number; ingredients: KitchenStockReturnIngredient[] }

export type SessionOrderResponse = {
  id: number
  restaurantId: number
  tableId: number
  tableSessionId: number | null
  reservationId: number | null
  waiterUserId: number | null
  sourceId: number
  statusId: number
  openedAt: string
  sentToKitchenAt: string | null
  servedAt: string | null
  usesWaiterPreparation: boolean
  canMarkReadyByWaiter: boolean
  canMarkServed: boolean
  canCancel: boolean
  canRequestCancellation: boolean
  canForwardCancellationRequest: boolean
  cancellationRequest: OrderCancellationRequestResponse | null
  cancelledAt: string | null
  cancellationReason: string | null
  note: string | null
  subtotal: number
  items: {
    id: number
    itemId: number
    name: string
    quantity: number
    cancelledQuantity: number
    unitPrice: number
    lineTotal: number
    note: string | null
  }[]
}

export type CustomerTableSessionResponse = {
  id: number
  restaurantId: number
  restaurantName: string
  tableId: number
  tableName: string
  reservationId: number | null
  statusId: number
  openedAt: string
  closedAt: string | null
  timeZone: string
  canCreateOrder: boolean
}

export type CustomerSessionOrderResponse = {
  id: number
  restaurantId: number
  tableId: number
  tableSessionId: number
  reservationId: number | null
  statusId: number
  openedAt: string
  sentToKitchenAt: string | null
  acceptedAt: string | null
  preparingAt: string | null
  readyAt: string | null
  servedAt: string | null
  closedAt: string | null
  canCancel: boolean
  canRequestCancellation: boolean
  cancellationRequest: OrderCancellationRequestResponse | null
  cancelledAt: string | null
  cancellationReason: string | null
  subtotal: number
  items: {
    id: number
    itemId: number
    name: string
    quantity: number
    cancelledQuantity: number
    unitPrice: number
    lineTotal: number
  }[]
}

export type KitchenOrderResponse = {
  id: number
  restaurantId: number
  tableId: number
  tableName: string
  timeZone: string
  tableSessionId: number | null
  waiterUserId: number | null
  statusId: number
  openedAt: string
  sentToKitchenAt: string
  acceptedAt: string | null
  preparingAt: string | null
  readyAt: string | null
  acceptedByUserId: number | null
  preparingByUserId: number | null
  readyByUserId: number | null
  canAccept: boolean
  canStartPreparing: boolean
  canMarkReady: boolean
  canDecideCancellationRequest: boolean
  cancellationRequest: OrderCancellationRequestResponse | null
  stockReturns: StockReturnEntry[] | null
  note: string | null
  items: { id: number; itemId: number; name: string; quantity: number; cancelledQuantity: number; note: string | null }[]
}

function mapOrderCancellationRequest(value: unknown): OrderCancellationRequestResponse | null {
  if (!value || typeof value !== 'object') return null
  const record = value as AnyRecord
  return {
    id: num(record.id),
    statusId: num(record.statusId),
    reason: str(record.reason),
    requestedAt: str(record.requestedAt),
    forwardedAt: record.forwardedAt == null ? null : str(record.forwardedAt),
    resolvedAt: record.resolvedAt == null ? null : str(record.resolvedAt),
    decisionReason: record.decisionReason == null ? null : str(record.decisionReason),
    ingredientsUnused: typeof record.ingredientsUnused === 'boolean' ? record.ingredientsUnused : null,
    stockReturnMode: [1, 2, 3].includes(num(record.stockReturnMode)) ? num(record.stockReturnMode) as StockReturnMode : null,
    stockReturnedAt: record.stockReturnedAt == null ? null : str(record.stockReturnedAt),
    items: record.items == null ? null : asArray<AnyRecord>(record.items).map(item => ({
      orderItemId: num(item.orderItemId), quantity: num(item.quantity), name: str(item.name),
    })),
  }
}

// API cavabını ofisiantın masa sessiyası modelinə çevirir.
function mapWaiterTableSession(record: AnyRecord): WaiterTableSessionResponse {
  return {
    id: num(record.id),
    restaurantId: num(record.restaurantId),
    tableId: num(record.tableId),
    tableNo: num(record.tableNo),
    tableName: record.tableName == null ? null : str(record.tableName),
    tableCapacity: num(record.tableCapacity),
    statusId: num(record.statusId),
    reservationId: record.reservationId == null ? null : num(record.reservationId),
    customerName: record.customerName == null ? null : str(record.customerName),
    peopleCount: record.peopleCount == null ? null : num(record.peopleCount),
    openedAt: str(record.openedAt),
    mustVacateAt: record.mustVacateAt == null ? null : str(record.mustVacateAt),
    requiresCloseReview: bool(record.requiresCloseReview),
    closeReviewDueAt: str(record.closeReviewDueAt) || null,
    closeReviewConfirmedAt: str(record.closeReviewConfirmedAt) || null,
    timeZone: str(record.timeZone, 'Asia/Baku'),
    readyOrderCount: Math.max(0, num(record.readyOrderCount)),
    unsentOrderCount: Math.max(0, num(record.unsentOrderCount)),
    canCreateOrders: readNewOrderAvailability(record),
  }
}

// Köhnə serverdə sahə yoxdur; mövcud sahəni yalnız həqiqi boolean kimi qəbul et.
function readNewOrderAvailability(record: unknown) {
  const value = (record as AnyRecord | null)?.canCreateOrders
  return value == null ? undefined : value === true
}

function mapWaiterReadyOrder(record: AnyRecord): WaiterReadyOrderResponse {
  return {
    order: mapSessionOrder(record.order as AnyRecord),
    tableName: record.tableName == null ? null : str(record.tableName),
    tableNo: num(record.tableNo),
    timeZone: str(record.timeZone, 'Asia/Baku'),
    readyAt: str(record.readyAt),
  }
}

// Sifarişin serverdə saxlanmış məhsul və qiymət şəklini UI modelinə çevirir.
function mapSessionOrder(record: AnyRecord): SessionOrderResponse {
  return {
    id: num(record.id),
    restaurantId: num(record.restaurantId),
    tableId: num(record.tableId),
    tableSessionId: record.tableSessionId == null ? null : num(record.tableSessionId),
    reservationId: record.reservationId == null ? null : num(record.reservationId),
    waiterUserId: record.waiterUserId == null ? null : num(record.waiterUserId),
    sourceId: num(record.sourceId),
    statusId: num(record.statusId),
    openedAt: str(record.openedAt),
    sentToKitchenAt: record.sentToKitchenAt == null ? null : str(record.sentToKitchenAt),
    servedAt: record.servedAt == null ? null : str(record.servedAt),
    usesWaiterPreparation: record.usesWaiterPreparation === true,
    canMarkReadyByWaiter: record.canMarkReadyByWaiter === true,
    canMarkServed: bool(record.canMarkServed),
    canCancel: bool(record.canCancel),
    canRequestCancellation: bool(record.canRequestCancellation),
    canForwardCancellationRequest: bool(record.canForwardCancellationRequest),
    cancellationRequest: mapOrderCancellationRequest(record.cancellationRequest),
    cancelledAt: record.cancelledAt == null ? null : str(record.cancelledAt),
    cancellationReason: record.cancellationReason == null ? null : str(record.cancellationReason),
    note: record.note == null ? null : str(record.note),
    subtotal: num(record.subtotal),
    items: asArray<AnyRecord>(record.items).map((item) => ({
      id: num(item.id),
      itemId: num(item.itemId),
      name: str(item.name),
      quantity: num(item.quantity),
      cancelledQuantity: item.cancelledQuantity == null ? 0 : Number(item.cancelledQuantity),
      unitPrice: num(item.unitPrice),
      lineTotal: num(item.lineTotal),
      note: item.note == null ? null : str(item.note),
    })),
  }
}

// Müştəri cavabını işçi sessiyası modelindən ayrı saxlayır.
function mapCustomerTableSession(record: AnyRecord): CustomerTableSessionResponse {
  return {
    id: num(record.id),
    restaurantId: num(record.restaurantId),
    restaurantName: str(record.restaurantName),
    tableId: num(record.tableId),
    tableName: str(record.tableName),
    reservationId: record.reservationId == null ? null : num(record.reservationId),
    statusId: num(record.statusId),
    openedAt: str(record.openedAt),
    closedAt: record.closedAt == null ? null : str(record.closedAt),
    timeZone: str(record.timeZone).trim() || 'Asia/Baku',
    canCreateOrder: bool(record.canCreateOrder),
  }
}

// Müştəri cavabına daxili qeyd və işçi identifikatoru daşımır.
function mapCustomerSessionOrder(record: AnyRecord): CustomerSessionOrderResponse {
  return {
    id: num(record.id),
    restaurantId: num(record.restaurantId),
    tableId: num(record.tableId),
    tableSessionId: num(record.tableSessionId),
    reservationId: record.reservationId == null ? null : num(record.reservationId),
    statusId: num(record.statusId),
    openedAt: str(record.openedAt),
    sentToKitchenAt: record.sentToKitchenAt == null ? null : str(record.sentToKitchenAt),
    acceptedAt: record.acceptedAt == null ? null : str(record.acceptedAt),
    preparingAt: record.preparingAt == null ? null : str(record.preparingAt),
    readyAt: record.readyAt == null ? null : str(record.readyAt),
    servedAt: record.servedAt == null ? null : str(record.servedAt),
    closedAt: record.closedAt == null ? null : str(record.closedAt),
    canCancel: bool(record.canCancel),
    canRequestCancellation: bool(record.canRequestCancellation),
    cancellationRequest: mapOrderCancellationRequest(record.cancellationRequest),
    cancelledAt: record.cancelledAt == null ? null : str(record.cancelledAt),
    cancellationReason: record.cancellationReason == null ? null : str(record.cancellationReason),
    subtotal: num(record.subtotal),
    items: asArray<AnyRecord>(record.items).map((item) => ({
      id: num(item.id),
      itemId: num(item.itemId),
      name: str(item.name),
      quantity: num(item.quantity),
      cancelledQuantity: item.cancelledQuantity == null ? 0 : Number(item.cancelledQuantity),
      unitPrice: num(item.unitPrice),
      lineTotal: num(item.lineTotal),
    })),
  }
}

// Mətbəx modeli yalnız hazırlıq üçün lazım olan məhsul və vaxt məlumatını daşıyır.
function mapKitchenOrder(record: AnyRecord): KitchenOrderResponse {
  return {
    id: num(record.id),
    restaurantId: num(record.restaurantId),
    tableId: num(record.tableId),
    tableName: str(record.tableName),
    timeZone: str(record.timeZone).trim() || 'Asia/Baku',
    tableSessionId: record.tableSessionId == null ? null : num(record.tableSessionId),
    waiterUserId: record.waiterUserId == null ? null : num(record.waiterUserId),
    statusId: num(record.statusId),
    openedAt: str(record.openedAt),
    sentToKitchenAt: str(record.sentToKitchenAt),
    acceptedAt: record.acceptedAt == null ? null : str(record.acceptedAt),
    preparingAt: record.preparingAt == null ? null : str(record.preparingAt),
    readyAt: record.readyAt == null ? null : str(record.readyAt),
    acceptedByUserId: record.acceptedByUserId == null ? null : num(record.acceptedByUserId),
    preparingByUserId: record.preparingByUserId == null ? null : num(record.preparingByUserId),
    readyByUserId: record.readyByUserId == null ? null : num(record.readyByUserId),
    canAccept: bool(record.canAccept),
    canStartPreparing: bool(record.canStartPreparing),
    canMarkReady: bool(record.canMarkReady),
    canDecideCancellationRequest: bool(record.canDecideCancellationRequest),
    cancellationRequest: mapOrderCancellationRequest(record.cancellationRequest),
    stockReturns: record.stockReturns == null ? null : asArray<AnyRecord>(record.stockReturns).map((item) => ({
      inventoryItemId: item.inventoryItemId == null ? Number.NaN : num(item.inventoryItemId),
      returnQuantity: str(item.returnQuantityText ?? item.returnQuantity),
    })),
    note: record.note == null ? null : str(record.note),
    items: asArray<AnyRecord>(record.items).map((item) => ({
      id: num(item.id),
      itemId: num(item.itemId),
      name: str(item.name),
      quantity: num(item.quantity),
      cancelledQuantity: item.cancelledQuantity == null ? 0 : Number(item.cancelledQuantity),
      note: item.note == null ? null : str(item.note),
    })),
  }
}

function mapKitchenStockReturnPreview(value: unknown, orderId: number): KitchenStockReturnPreview {
  if (!value || typeof value !== 'object') throw new Error('Invalid stock return preview')
  const record = value as AnyRecord
  if (num(record.orderId) !== orderId || !Array.isArray(record.ingredients)) throw new Error('Invalid stock return preview')
  const ingredients = record.ingredients.map((value: unknown) => {
    if (!value || typeof value !== 'object') throw new Error('Invalid stock return preview')
    const ingredient = value as AnyRecord
    const inventoryItemId = Number(ingredient.inventoryItemId)
    const unitId = Number(ingredient.unitId)
    const consumedQuantity = str(ingredient.consumedQuantityText ?? ingredient.consumedQuantity)
    if (ingredient.consumedQuantityText == null && typeof ingredient.consumedQuantity === 'number' && ingredient.consumedQuantity > 1_000_000_000 || !/^(?:0|[1-9]\d{0,11})(?:\.\d{1,6})?$/.test(consumedQuantity) || !Number.isSafeInteger(inventoryItemId) || inventoryItemId <= 0 || !Number.isSafeInteger(unitId) || unitId <= 0 || !str(ingredient.name).trim()) throw new Error('Invalid stock return preview')
    return { inventoryItemId, name: str(ingredient.name), unitId, unitName: str(ingredient.unitName), unitCode: str(ingredient.unitCode), consumedQuantity }
  })
  if (new Set(ingredients.map((item) => item.inventoryItemId)).size !== ingredients.length) throw new Error('Invalid stock return preview')
  return { orderId, ingredients }
}

export type ReservationWaitingInfo = {
  waitingSinceAt: string
  waitingMinutes: number
  serviceDelayMinutes: number
  isOverdue: boolean
}

export type ReservationHistoryItem = {
  id: number
  fromStatus?: string | null
  toStatus: string
  changedAt: string
  actorType: 'Customer' | 'Restaurant' | 'System' | string
  reason?: string | null
  reasonLabel?: string | null
}

export type ReservationRefundHistoryItem = ReservationHistoryItem & {
  fromStatusId?: number | null
  toStatusId?: number
  fromStatusLabel?: string | null
  toStatusLabel?: string | null
  reasonLabel?: string | null
}

export type ReservationArrivalOffer = {
  consentToken: string
  arrivalAt: string
  noShowDeadlineAt: string
  mustVacateAt?: string | null
  decisionExpiresAt: string
  accepted: boolean
  hasDeposit: boolean
  refundAvailable: boolean
  timeZone: string
}

export type ReservationArrivalOptions = {
  canRequest: boolean
  arrivalChoices: string[]
  offer?: ReservationArrivalOffer | null
  timeZone: string
}

export type ReservationHistoryResponse = {
  reservationId: number
  arrivedAt?: string | null
  seatedAt?: string | null
  items: ReservationHistoryItem[]
}

export type ReservationRefundResponse = {
  id: number
  reservationId: number
  statusId: number
  status: string
  statusLabel?: string | null
  workflowFlowCode: string
  amount: number
  currencyCode: string
  requestedAt: string
  eligibilityReason: string
  customerNextStep?: string | null
  cancellationReason?: string | null
  refundedAt?: string | null
  sourcePaymentId?: number | null
  isTest?: boolean
  requiresManualReview?: boolean
  canSimulate?: boolean
  history: ReservationRefundHistoryItem[]
}

export type PaymentCapabilities = {
  enabled: boolean
  isTest: boolean
  mode: string
  message: string
}

export type CheckoutPaymentResponse = {
  id: number
  reservationId: number
  amount: number
  currencyCode: string
  statusId: number
  status: string
  isTest: boolean
  checkoutUrl?: string | null
  expiresAt?: string | null
  paidAt?: string | null
  refundedAt?: string | null
  requiresRefund: boolean
}

export type ReservationPaymentSummary = {
  reservationId: number
  enabled: boolean
  isTest: boolean
  canAuthorize: boolean
  canPay: boolean
  latestPayment?: CheckoutPaymentResponse | null
}

export type SessionBillPaymentResponse = {
  id: number
  tableSessionId: number
  amount: number
  currencyCode: string
  statusId: number
  status: string
  isTest: boolean
  checkoutUrl?: string | null
  paidAt?: string | null
  requiresRefund: boolean
}

export type SessionBillResponse = {
  tableSessionId: number
  restaurantId: number
  reservationId: number | null
  currencyCode: string
  totalAmount: number
  depositCreditAmount: number
  paidAmount: number
  remainingAmount: number
  hasUnservedOrders: boolean
  isOpen: boolean
  enabled: boolean
  isTest: boolean
  canPay: boolean
  canClose: boolean
  latestPayment: SessionBillPaymentResponse | null
}

export type ReservationActionResponse = {
  reservationId: number
  statusId: number
  status: string
  message: string
}

export type ReservationCancellationRequest = {
  reason?: string | null
}

export type ReservationQuery = {
  pageNumber?: number
  pageSize?: number
  statusId?: number | null
  reservedDate?: string
  restaurantName?: string
}

export type RestaurantReservationQuery = ReservationQuery & {
  tableId?: string
  waitingOnly?: boolean
}

type CopyTableRequest = {
  tableNo?: string
  name?: string
  copyCount?: string
  copies?: Array<{
    tableNo?: string
    name?: string
  }>
}

type CreateCategoryRequest = {
  name: string
  sortOrder?: number | null
  translations?: TranslationPayload[]
}

type UpdateCategoryRequest = CreateCategoryRequest & {
  isActive: boolean
}

type CreateMenuItemRequest = {
  categoryId: string
  statusId: number
  name: string
  description: string
  basePrice: number
  isAvailable: boolean
  unavailableReason?: string
  fileId?: number | null
  translations?: TranslationPayload[]
}

type UpdateMenuItemRequest = CreateMenuItemRequest & {
  salesCount?: number
}

type CreateInventoryItemRequest = {
  name: string
  translations?: TranslationPayload[]
  unitId: number
  quantityOnHand: number
  lowStockThreshold: number
}

type UpdateInventoryItemRequest = {
  name: string
  translations?: TranslationPayload[]
  unitId: number
  lowStockThreshold: number
  isActive?: boolean
}

type CreateInventoryMovementRequest = {
  quantity: number
  unitId: number
  movementTypeId: number
  purchaseUnitPrice?: number | null
  reason?: string | null
}

type InventoryQuery = {
  search?: string
  onlyLowStock?: boolean
  pageNumber?: number
  pageSize?: number
}

type InventoryMovementQuery = {
  pageNumber?: number
  pageSize?: number
}

type CreateRecipeRequest = {
  inventoryItemId: string
  quantity: number
  unitId: number
}

type UpdateRecipeRequest = CreateRecipeRequest & {
  isActive: boolean
}

type UpdateProfileRequest = {
  name: string
  surname: string
  email: string
  phone: string
  fileId?: number | null
}

type AuditLogQuery = {
  action?: string
  dateFrom?: string
  dateTo?: string
  pageNumber?: number
  pageSize?: number
}

type UploadedFile = {
  id: number
  token: string
  fileName: string
  url: string
  isAttached: boolean
}

async function safe<T>(request: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await request()
  } catch (error) {
    if (import.meta.env.VITE_ENABLE_API_FALLBACKS === 'true') {
      return fallback
    }

    throw error
  }
}

function extractAuthTokens(data: unknown): AuthResponse {
  if (!data || typeof data !== 'object') {
    return { accessToken: '', refreshToken: '' }
  }

  const record = data as AnyRecord
  return {
    accessToken: str(record.accessToken || record.token || record.jwtToken || record.jwt || record.access_token),
    refreshToken: str(record.refreshToken || record.refresh_token),
  }
}

async function listRestaurants(query = '') {
  const result = await httpClient<unknown>(`${endpoints.restaurants.adminList}${query}`)
  return asArray<AnyRecord>(result.data).map(mapRestaurant)
}

async function emptyListOnCategoryEmpty<T>(request: () => Promise<T[]>): Promise<T[]> {
  try {
    return await request()
  } catch (error) {
    if (error instanceof ApiError && error.code === 'CategoryIsEmpty') {
      return []
    }

    throw error
  }
}

async function fetchPublicMenu(restaurantId: string, options?: { signal?: AbortSignal; photosOnly?: boolean; strictResponse?: boolean }) {
  const result = await httpClient<unknown>(endpoints.publicRestaurant.menu(restaurantId), { signal: options?.signal, ...(options?.photosOnly ? { skipAuthRefresh: true, sessionEffects: 'none' as const } : {}) })
  const categoryRecords = asArray<AnyRecord>(result.data)
  if (options?.strictResponse && !Array.isArray(result.data)) throw new Error(i18n.t('ui.profileRead.failed'))

  const categories = categoryRecords.map((category) => mapCategory(category, restaurantId))
  const items = categoryRecords.flatMap((category) => {
    const categoryId = str(category.id || category.categoryId)
    const categoryName = str(category.name)

    return asArray<AnyRecord>(category.items).map((item) =>
      mapMenuItem(
        {
          ...item,
          categoryId: item.categoryId || categoryId,
          categoryName: item.categoryName || categoryName,
        },
        restaurantId,
        options?.photosOnly ? '' : undefined,
      ),
    )
  })

  if (options?.strictResponse && [...categories, ...items].some(row => row.restaurantId !== restaurantId)) throw new Error(i18n.t('ui.profileRead.failed'))
  return { categories, items }
}

function fallbackPublicMenu(restaurantId: string) {
  return {
    categories: menuCategories.filter((category) => category.restaurantId === restaurantId && category.isActive),
    items: menuItems.filter((item) => item.restaurantId === restaurantId && item.isActive),
  }
}

async function fetchContractRecords(query: ContractRecordQuery = {}): Promise<ContractRecord[]> {
  const restaurantList = (await listRestaurants()).filter(
    (restaurant) => !query.restaurantId || query.restaurantId === 'all' || restaurant.id === query.restaurantId,
  )
  const entries = await Promise.all(
    restaurantList.map(async (restaurant) => {
      const result = await httpClient<unknown>(buildContractListEndpoint(restaurant.id, query))
      const contractList = asArray<AnyRecord>(result.data).map((contract) => mapContract(contract, restaurant.id))

      return contractList.map((contract) => ({
        contract,
        restaurantName: restaurant.name,
      }))
    }),
  )

  return entries.flat()
}

function buildContractListEndpoint(restaurantId: string, query: ContractRecordQuery) {
  const params = new URLSearchParams()

  if (query.pageNumber) params.set('PageNumber', String(query.pageNumber))
  if (query.pageSize) params.set('PageSize', String(query.pageSize))
  if (query.search?.trim()) params.set('Search', query.search.trim())
  if (query.dateFrom) params.set('EndDateFrom', toUtcDayBoundary(query.dateFrom, 'start'))
  if (query.dateTo) params.set('EndDateTo', toUtcDayBoundary(query.dateTo, 'end'))
  if (query.expiringInDays) params.set('ExpiringInDays', query.expiringInDays)
  if (query.statusId && query.statusId !== 'all' && /^\d+$/.test(query.statusId)) params.set('StatusId', query.statusId)

  const search = params.toString()
  return search ? `${endpoints.contracts.paged(restaurantId)}?${search}` : endpoints.contracts.list(restaurantId)
}

function extractCreatedId(data: unknown) {
  if (data && typeof data === 'object') {
    const record = data as AnyRecord
    return str(record.id || record.contractId || record.data || record.value)
  }

  return str(data)
}

function appendIfPresent(formData: FormData, key: string, value: unknown) {
  if (value !== undefined && value !== null && value !== '') {
    formData.set(key, String(value))
  }
}

function appendTranslations(formData: FormData, translations?: TranslationPayload[]) {
  translations?.forEach((translation, index) => {
    formData.set(`Translations[${index}].LanguageCode`, translation.languageCode)
    for (const [field, value] of Object.entries(translation)) {
      if (field !== 'languageCode' && value !== undefined) {
        formData.set(`Translations[${index}].${field[0].toUpperCase()}${field.slice(1)}`, value)
      }
    }
  })
}

function mapLookup(record: AnyRecord): LookupItem {
  return {
    id: num(record.id || record.value),
    code: str(record.code || record.key || record.name),
    name: str(record.name || record.label || record.code),
    isStaffAssignable: record.isStaffAssignable == null ? undefined : bool(record.isStaffAssignable),
  }
}

function mapRestaurantGroup(record: AnyRecord): RestaurantGroup {
  return {
    id: str(record.id || record.restaurantGroupId),
    name: str(record.name),
    legalName: str(record.legalName || record.restaurantGroupLegalName),
    email: str(record.email) || undefined,
    isActive: bool(record.isActive, true),
  }
}

function mapUploadedFile(record: AnyRecord): UploadedFile {
  return {
    id: num(record.id || record.fileId),
    token: str(record.token),
    fileName: str(record.fileName || record.name),
    url: str(record.url || record.fileUrl),
    isAttached: bool(record.isAttached),
  }
}

function mapGeocodeAddress(record: AnyRecord): GeocodeAddressResponse {
  return {
    displayName: str(record.displayName || record.DisplayName),
    latitude: num(record.latitude ?? record.Latitude),
    longitude: num(record.longitude ?? record.Longitude),
    placeId: str(record.placeId || record.PlaceId) || null,
    timeZone: str(record.timeZone || record.TimeZone) || null,
  }
}

function mapTableAvailability(record: AnyRecord, restaurantId: string, fallbackReservedAt: string): TableAvailabilityResponse {
  const tableRecords = asArray<AnyRecord>(record.tables || record.availableTables || record.available || record.items || record.data)
  const availableTables = tableRecords.map((table) => mapTable(table, restaurantId))
  const availableCount = num(record.availableCount ?? record.count ?? record.totalCount, availableTables.length)
  const hasAvailableTable = bool(record.hasAvailableTable ?? record.hasAvailableTables ?? record.isAvailable, availableCount > 0)

  return {
    reservedAt: str(record.reservedAt || record.ReservedAt, fallbackReservedAt),
    reservationArrivalCutoffAt: str(record.reservationArrivalCutoffAt ?? record.ReservationArrivalCutoffAt) || null,
    isReservationArrivalAllowed: bool(record.isReservationArrivalAllowed ?? record.IsReservationArrivalAllowed, true),
    depositAmount: record.depositAmount == null && record.DepositAmount == null
      ? undefined
      : num(record.depositAmount ?? record.DepositAmount),
    reservationPreBlockMinutes: num(record.reservationPreBlockMinutes || record.ReservationPreBlockMinutes),
    tableTurnoverBufferMinutes: num(record.tableTurnoverBufferMinutes || record.TableTurnoverBufferMinutes),
    restaurantTimeZone: str(record.restaurantTimeZone || record.RestaurantTimeZone) || undefined,
    messageCode: str(record.messageCode || record.MessageCode),
    message: str(record.message || record.Message),
    isRestaurantOpen: bool(record.isRestaurantOpen ?? record.IsRestaurantOpen, true),
    hasAvailableTable,
    availableCount,
    tables: availableTables,
  }
}

function mapReservationResponse(record: AnyRecord): ReservationResponse {
  const refundRequest = record.refundRequest && typeof record.refundRequest === 'object'
    ? record.refundRequest as AnyRecord : null
  return {
    id: num(record.id || record.reservationId),
    restaurantId: num(record.restaurantId),
    tableId: num(record.tableId),
    reservedAt: str(record.reservedAt || record.ReservedAt),
    reservationArrivalCutoffAt: str(record.reservationArrivalCutoffAt ?? record.ReservationArrivalCutoffAt) || null,
    noShowDeadlineAt: str(record.noShowDeadlineAt || record.NoShowDeadlineAt),
    timeZone: str(record.timeZone) || null,
    mustVacateAt: str(record.mustVacateAt || record.MustVacateAt) || null,
    peopleCount: num(record.peopleCount),
    statusId: num(record.statusId),
    status: str(record.status || record.statusName),
    workflowFlowCode: str(record.workflowFlowCode || record.flowCode),
    depositAmount: num(record.depositAmount),
    isRefundEligible: bool(record.isRefundEligible),
    refundRequest: refundRequest
      ? {
          amount: num(refundRequest.amount),
          currencyCode: str(refundRequest.currencyCode),
          message: str(refundRequest.message),
        }
      : null,
    holdExpiresAt: str(record.holdExpiresAt || record.HoldExpiresAt) || null,
    restaurantResponseExpiresAt: str(record.restaurantResponseExpiresAt || record.RestaurantResponseExpiresAt) || null,
    cancellationDeadline: str(record.cancellationDeadline || record.CancellationDeadline) || null,
    refundCancellationDeadlineAt: str(record.refundCancellationDeadlineAt) || null,
    hasConfirmedDeposit: bool(record.hasConfirmedDeposit),
    canCancelWithRefund: bool(record.canCancelWithRefund),
    expectedArrivalAt: str(record.expectedArrivalAt) || null,
    arrivalDecisionExpiresAt: str(record.arrivalDecisionExpiresAt) || null,
    arrivedAt: str(record.arrivedAt) || null,
    seatedAt: str(record.seatedAt) || null,
    tableSessionId: record.tableSessionId == null ? null : num(record.tableSessionId),
    requiresSessionCloseReview: bool(record.requiresSessionCloseReview),
    sessionCloseReviewDueAt: str(record.sessionCloseReviewDueAt) || null,
    sessionCloseReviewConfirmedAt: str(record.sessionCloseReviewConfirmedAt) || null,
    canCompleteSession: bool(record.canCompleteSession),
    waiting: record.waiting && typeof record.waiting === 'object'
      ? {
          waitingSinceAt: str((record.waiting as AnyRecord).waitingSinceAt),
          waitingMinutes: num((record.waiting as AnyRecord).waitingMinutes),
          serviceDelayMinutes: num((record.waiting as AnyRecord).serviceDelayMinutes),
          isOverdue: bool((record.waiting as AnyRecord).isOverdue),
        }
      : null,
    requiresReceptionReview: bool(record.requiresReceptionReview),
    departureReason: [1, 2].includes(num(record.departureReason))
      ? num(record.departureReason) as 1 | 2 : null,
    restaurantName: str(record.restaurantName || record.RestaurantName) || null,
    tableName: str(record.tableName || record.TableName) || null,
    customerName: str(record.customerName || record.CustomerName) || null,
  }
}

function mapReservationHistoryResponse(record: AnyRecord): ReservationHistoryResponse {
  const items = Array.isArray(record.items)
    ? record.items.map((item) => {
        const history = item && typeof item === 'object' ? item as AnyRecord : {}
        return {
          id: num(history.id),
          fromStatus: str(history.fromStatus) || null,
          toStatus: str(history.toStatus || history.status),
          changedAt: str(history.changedAt),
          actorType: str(history.actorType),
          reason: str(history.reason) || null,
          reasonLabel: str(history.reasonLabel) || null,
        }
      })
    : []

  return {
    reservationId: num(record.reservationId),
    arrivedAt: str(record.arrivedAt) || null,
    seatedAt: str(record.seatedAt) || null,
    items,
  }
}

function mapReservationActionResponse(record: AnyRecord): ReservationActionResponse {
  return {
    reservationId: num(record.reservationId || record.id),
    statusId: num(record.statusId),
    status: str(record.status),
    message: str(record.message),
  }
}

function appendReservationQuery(endpoint: string, query: RestaurantReservationQuery = {}) {
  const params = new URLSearchParams()

  if (query.pageNumber) params.set('PageNumber', String(query.pageNumber))
  if (query.pageSize) params.set('PageSize', String(query.pageSize))
  if (query.statusId) params.set('StatusId', String(query.statusId))
  if (query.reservedDate) params.set('ReservedDate', toUtcDayBoundary(query.reservedDate, 'start'))
  if (query.restaurantName?.trim()) params.set('RestaurantName', query.restaurantName.trim())
  if (query.tableId) params.set('TableId', query.tableId)
  if (query.waitingOnly) params.set('WaitingOnly', 'true')

  const search = params.toString()
  return search ? `${endpoint}?${search}` : endpoint
}

function resolvePublicApiAssetUrl(value: string) {
  if (!value) {
    return value
  }

  const apiPath = extractApiPath(value)
  if (!apiPath) {
    return value
  }

  return `${getApiOrigin()}${apiPath}`
}

function extractApiPath(value: string) {
  if (value.startsWith('/api/')) {
    return value
  }

  if (!/^https?:\/\//i.test(value)) {
    return ''
  }

  try {
    const url = new URL(value)
    return url.pathname.startsWith('/api/') ? `${url.pathname}${url.search}` : ''
  } catch {
    return ''
  }
}

function mapUserProfile(record: AnyRecord): UserProfile {
  const role = record.role && typeof record.role === 'object' ? record.role as AnyRecord : null
  const profileRecords = asArray<AnyRecord>(record.profiles || record.assignments || record.restaurantRoles)

  return {
    id: str(record.id || record.userId),
    name: str(record.name),
    surname: str(record.surname),
    email: str(record.email),
    phone: str(record.phone),
    isActive: bool(record.isActive, true),
    rating: num(record.rating),
    roleId: num(record.roleId ?? role?.id),
    role: str(record.roleName || role?.name || record.role),
    restaurantId: record.restaurantId ? str(record.restaurantId) : undefined,
    restaurantName: str(record.restaurantName),
    fileUrl: resolvePublicApiAssetUrl(str(record.fileUrl)) || undefined,
    profiles: profileRecords
      .map((profileRecord) => {
        const restaurant = profileRecord.restaurant && typeof profileRecord.restaurant === 'object'
          ? profileRecord.restaurant as AnyRecord
          : null
        const profileRole = profileRecord.role && typeof profileRecord.role === 'object'
          ? profileRecord.role as AnyRecord
          : null

        return {
          restaurantId: str(profileRecord.restaurantId),
          restaurantName: str(profileRecord.restaurantName || restaurant?.name),
          roleId: num(profileRecord.roleId || profileRole?.id),
          roleName: str(profileRecord.roleName || profileRole?.name),
          isActive: bool(profileRecord.isActive, true),
        }
      })
      .filter((profileRecord) => profileRecord.restaurantId && profileRecord.roleId),
  }
}

function mapUserSession(record: AnyRecord): UserSession {
  return {
    sessionId: str(record.sessionId),
    device: str(record.device, 'Naməlum cihaz'),
    ipAddress: str(record.ipAddress) || undefined,
    createdAt: str(record.createdAt),
    lastSeenAt: str(record.lastSeenAt),
    expiresAt: str(record.expiresAt),
    isCurrent: bool(record.isCurrent),
  }
}

function mapWorkflowAction(record: AnyRecord): WorkflowAction {
  return {
    code: str(record.code || record.actionCode),
    label: str(record.label || record.name || record.code),
    httpMethod: str(record.httpMethod || record.method, 'POST'),
    endpoint: str(record.endpoint || record.url),
    requiresConfirmation: bool(record.requiresConfirmation),
    requiresReason: bool(record.requiresReason),
    sortOrder: num(record.sortOrder),
  }
}

type WorkflowActionsQuery = { flowCode: string; statusId: number; restaurantId?: string; entityId?: string }

async function fetchWorkflowActions(request: WorkflowActionsQuery): Promise<WorkflowAction[]> {
  const params = new URLSearchParams({ statusId: String(request.statusId) })
  if (request.restaurantId) params.set('restaurantId', request.restaurantId)
  if (request.entityId) params.set('entityId', request.entityId)

  const result = await httpClient<unknown>(`${endpoints.workflow.actions(request.flowCode)}?${params.toString()}`)
  return asArray<AnyRecord>(result.data).map(mapWorkflowAction)
}

function mapAuditLog(record: AnyRecord): AuditLogEntry {
  const occurredAt = str(record.occurredAt || record.createdAt || record.timestamp)
  const actorName = str(record.actorFullName || record.actorName || record.createdBy || record.userName)
  const entityName = str(record.entityName || record.entity)
  const entityId = str(record.entityId)
  const details = asArray(record.details).map((detailRecord) => {
    const detail = detailRecord as AnyRecord

    return {
      label: str(detail.label),
      value: detail.value == null ? undefined : str(detail.value),
      oldValue: detail.oldValue == null ? undefined : str(detail.oldValue),
      newValue: detail.newValue == null ? undefined : str(detail.newValue),
    }
  })

  return {
    id: str(record.id || record.auditLogId),
    action: str(record.action || record.actionName),
    actionDisplayName: str(record.actionDisplayName || record.actionName),
    entityName,
    entityId,
    entityDisplayName: str(record.entityDisplayName),
    actorUserId: record.actorUserId == null && record.userId == null ? undefined : str(record.actorUserId || record.userId),
    actorName,
    actorRoleId: record.actorRoleId == null ? undefined : num(record.actorRoleId),
    actorRoleName: str(record.actorRoleName || record.roleName),
    actorEmail: str(record.actorEmail),
    traceId: str(record.correlationId || record.traceId),
    ipAddress: str(record.ipAddress),
    userAgent: str(record.userAgent),
    occurredAt,
    createdAt: occurredAt,
    description: str(record.description || record.message || `${entityName} #${entityId}`),
    details,
  }
}

type OutboxMessageQuery = {
  statusId?: string
  channelId?: string
  search?: string
  dateFrom?: string
  dateTo?: string
  pageNumber?: number
  pageSize?: number
}

function toUtcDayBoundary(value: string | undefined, boundary: 'start' | 'end') {
  if (!value) {
    return ''
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value
  }

  const time = boundary === 'start' ? '00:00:00.000' : '23:59:59.999'
  return new Date(`${value}T${time}`).toISOString()
}

function buildAuditLogQuery(query: AuditLogQuery = {}) {
  const params = new URLSearchParams()

  if (query.action?.trim()) params.set('Action', query.action.trim())
  if (query.dateFrom) params.set('DateFrom', toUtcDayBoundary(query.dateFrom, 'start'))
  if (query.dateTo) params.set('DateTo', toUtcDayBoundary(query.dateTo, 'end'))
  if (query.pageNumber) params.set('PageNumber', String(query.pageNumber))
  if (query.pageSize) params.set('PageSize', String(query.pageSize))

  const search = params.toString()
  return search ? `?${search}` : ''
}

function mapNotification(record: AnyRecord): NotificationItem {
  return {
    id: str(record.id || record.notificationId),
    restaurantId: record.restaurantId == null ? undefined : str(record.restaurantId),
    title: str(record.title),
    message: str(record.message),
    typeId: num(record.typeId),
    typeName: str(record.typeName),
    channelId: num(record.channelId),
    statusId: num(record.statusId),
    isRead: bool(record.isRead),
    readAt: str(record.readAt) || undefined,
    payloadJson: str(record.payloadJson) || undefined,
    relatedEntityType: str(record.relatedEntityType) || undefined,
    relatedEntityId: record.relatedEntityId == null ? undefined : str(record.relatedEntityId),
    createdAt: str(record.createdAt),
  }
}

function mapOutboxMessage(record: AnyRecord): OutboxMessage {
  return {
    id: str(record.id),
    eventType: str(record.eventType),
    aggregateType: str(record.aggregateType),
    aggregateId: num(record.aggregateId),
    channelId: num(record.channelId),
    channel: str(record.channel),
    statusId: num(record.statusId),
    status: str(record.status),
    recipient: str(record.recipient),
    recipientName: str(record.recipientName),
    subject: str(record.subject),
    retryCount: num(record.retryCount),
    maxRetryCount: num(record.maxRetryCount),
    occurredAt: str(record.occurredAt),
    processedAt: str(record.processedAt) || undefined,
    lockedUntil: str(record.lockedUntil) || undefined,
    nextRetryAt: str(record.nextRetryAt) || undefined,
    lastError: str(record.lastError) || undefined,
    relatedEntityType: str(record.relatedEntityType) || undefined,
    relatedEntityId: record.relatedEntityId == null ? undefined : num(record.relatedEntityId),
  }
}

function buildOutboxQuery(query: OutboxMessageQuery = {}) {
  const params = new URLSearchParams()

  if (query.statusId) params.set('StatusId', query.statusId)
  if (query.channelId) params.set('ChannelId', query.channelId)
  if (query.search?.trim()) params.set('Search', query.search.trim())
  if (query.dateFrom) params.set('DateFrom', toUtcDayBoundary(query.dateFrom, 'start'))
  if (query.dateTo) params.set('DateTo', toUtcDayBoundary(query.dateTo, 'end'))
  if (query.pageNumber) params.set('PageNumber', String(query.pageNumber))
  if (query.pageSize) params.set('PageSize', String(query.pageSize))

  const search = params.toString()
  return search ? `?${search}` : ''
}

function buildInventoryQuery(query: InventoryQuery = {}) {
  const params = new URLSearchParams()

  if (query.search?.trim()) params.set('Search', query.search.trim())
  if (query.onlyLowStock) params.set('OnlyLowStock', 'true')
  if (query.pageNumber) params.set('PageNumber', String(query.pageNumber))
  if (query.pageSize) params.set('PageSize', String(query.pageSize))

  const search = params.toString()
  return search ? `?${search}` : ''
}

function buildInventoryMovementQuery(query: InventoryMovementQuery = {}) {
  const params = new URLSearchParams()

  if (query.pageNumber) params.set('PageNumber', String(query.pageNumber))
  if (query.pageSize) params.set('PageSize', String(query.pageSize))

  const search = params.toString()
  return search ? `?${search}` : ''
}

function emptyPaginated<T>(): PaginatedResponse<T> {
  return {
    items: [],
    pageIndex: 1,
    totalPages: 1,
    totalCount: 0,
    hasPreviousPage: false,
    hasNextPage: false,
  }
}

function mapInventoryItem(record: AnyRecord, restaurantId: string): InventoryItem {
  const quantityOnHand = num(record.quantityOnHand)
  const quantityReserved = num(record.quantityReserved ?? 0)
  return {
    id: str(record.id || record.inventoryItemId),
    restaurantId: str(record.restaurantId, restaurantId),
    name: str(record.name),
    unitId: num(record.unitId),
    unitName: str(record.unitName),
    unitCode: str(record.unitCode || record.unit),
    quantityOnHand,
    quantityReserved,
    quantityAvailable: record.quantityAvailable == null ? quantityOnHand - quantityReserved : num(record.quantityAvailable),
    hasUnknownStockCost: typeof record.hasUnknownStockCost === 'boolean' ? record.hasUnknownStockCost : undefined,
    lowStockThreshold: num(record.lowStockThreshold),
    isLowStock: bool(record.isLowStock),
    isActive: bool(record.isActive, true),
  }
}

function readInventoryPurchaseCost(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

function mapInventoryMovement(record: AnyRecord, restaurantId: string, inventoryItemId: string): InventoryMovement {
  return {
    id: str(record.id || record.inventoryMovementId),
    restaurantId: str(record.restaurantId, restaurantId),
    inventoryItemId: str(record.inventoryItemId, inventoryItemId),
    quantityChange: num(record.quantityChange),
    purchaseCostAmount: readInventoryPurchaseCost(record.purchaseCostAmount),
    purchaseUnitPrice: readInventoryPurchaseCost(record.purchaseUnitPrice),
    unitId: num(record.unitId),
    unitName: str(record.unitName),
    unitCode: str(record.unitCode),
    movementTypeId: num(record.movementTypeId),
    movementType: str(record.movementType || record.movementTypeName),
    movementTypeCode: str(record.movementTypeCode),
    reason: record.reason == null ? null : str(record.reason),
    quantityAfterMovement: record.quantityAfterMovement == null ? null : num(record.quantityAfterMovement),
    relatedOrderId: record.relatedOrderId == null ? null : str(record.relatedOrderId),
    relatedOrderItemId: record.relatedOrderItemId == null ? null : num(record.relatedOrderItemId),
    orderItemName: record.orderItemName == null ? null : str(record.orderItemName),
    orderItemQuantity: record.orderItemQuantity == null ? null : num(record.orderItemQuantity),
    tableNo: record.tableNo == null ? null : num(record.tableNo),
    timeZone: record.timeZone == null ? null : str(record.timeZone),
    reversedMovementId: record.reversedMovementId == null ? null : num(record.reversedMovementId),
    createdAt: str(record.createdAt),
  }
}

function mapRecipe(record: AnyRecord, restaurantId: string, itemId: string): Recipe {
  return {
    id: str(record.id || record.recipeId),
    restaurantId: str(record.restaurantId, restaurantId),
    itemId: str(record.itemId, itemId),
    itemName: str(record.itemName),
    inventoryItemId: str(record.inventoryItemId),
    inventoryItemName: str(record.inventoryItemName),
    quantity: num(record.quantity),
    unitId: num(record.unitId),
    unitName: str(record.unitName),
    unitCode: str(record.unitCode),
    isActive: bool(record.isActive, true),
  }
}

export const ecafeApi = {
  contentTranslations: {
    detail: async (entityType: ContentEntityType, id: string): Promise<ContentTranslationResponse> => {
      const result = await httpClient<ContentTranslationResponse>(endpoints.contentTranslations.detail(entityType, id))
      if (!Array.isArray(result.data?.translations) || !result.data.translations.some((row) => row.languageCode === 'az')) {
        throw new Error('Azərbaycan dilində əsas mətn yüklənmədi.')
      }
      return result.data
    },
    save: async (entityType: ContentEntityType, id: string, languageCode: 'en' | 'ru',
      request: { expectedRevision: number; name?: string; description?: string; unavailableReason?: string },
    ): Promise<ContentTranslationResponse> =>
      (await httpClient<ContentTranslationResponse>(endpoints.contentTranslations.language(entityType, id, languageCode), {
        method: 'PUT', body: JSON.stringify(request),
      })).data,
    delete: async (entityType: ContentEntityType, id: string, languageCode: 'en' | 'ru', expectedRevision: number) =>
      httpClient<unknown>(`${endpoints.contentTranslations.language(entityType, id, languageCode)}?expectedRevision=${expectedRevision}`, {
        method: 'DELETE',
      }),
  },
  localization: {
    getPreference: async () => (await httpClient<{ language: string }>(endpoints.localization.preference)).data,
    setPreference: async (language: 'az' | 'en' | 'ru') =>
      (await httpClient<{ language: string }>(endpoints.localization.preference, {
        method: 'PUT', body: JSON.stringify({ language }),
      })).data,
    getDraft: async () => (await httpClient<LocalizationDraftResponse>(endpoints.localization.draft)).data,
    saveDraft: async (expectedRevision: number, entries: LocalizationEntry[]) =>
      (await httpClient<LocalizationDraftResponse>(endpoints.localization.draft, {
        method: 'PUT', body: JSON.stringify({ expectedRevision, entries }),
      })).data,
    publish: async (expectedRevision: number) =>
      (await httpClient<LocalizationReleaseResponse>(endpoints.localization.publish, {
        method: 'POST', body: JSON.stringify({ expectedRevision }),
      })).data,
    getReleases: async () => (await httpClient<LocalizationReleaseResponse[]>(endpoints.localization.releases)).data,
    rollback: async (releaseId: number, expectedRevision: number) =>
      (await httpClient<LocalizationReleaseResponse>(endpoints.localization.rollback(releaseId), {
        method: 'POST', body: JSON.stringify({ expectedRevision }),
      })).data,
  },
  auth: {
    login: (request: LoginRequest, signal?: AbortSignal) => withBrowserAuthCookieLock(async (): Promise<LoginResponse> => {
      const result = await httpClient<unknown>(endpoints.auth.login, {
        isAuthenticationAttempt: true,
        method: 'POST',
        body: JSON.stringify(request),
        authErrorMessage: 'Email və ya parol yanlışdır.',
        skipAuthRefresh: true,
        suppressAuthExpiredEvent: true,
        signal,
      })
      const challenge = parseMfaChallenge(result.data)
      if (challenge) return challenge
      const tokens = extractAuthTokens(result.data)
      recordBrowserSession(tokens.accessToken)
      return tokens
    }),
    register: (request: RegisterRequest) => withBrowserAuthCookieLock(async () => {
      const formData = new FormData()
      formData.set('Name', request.name)
      formData.set('Surname', request.surname)
      formData.set('Email', request.email)
      formData.set('Phone', request.phone)
      formData.set('Password', request.password)

      const result = await httpClient<unknown>(endpoints.auth.register, {
        isAuthenticationAttempt: true,
        method: 'POST',
        body: formData,
        skipAuthRefresh: true,
        suppressAuthExpiredEvent: true,
      })
      const tokens = extractAuthTokens(result.data)
      recordBrowserSession(tokens.accessToken)
      return tokens
    }),
    setPassword: (request: { token: string; password: string; confirmPassword: string }) =>
      httpClient<unknown>(endpoints.auth.setPassword, {
        method: 'POST',
        body: JSON.stringify(request),
        skipAuthRefresh: true,
        suppressAuthExpiredEvent: true,
      }),
    forgotPassword: (request: ForgotPasswordRequest) =>
      httpClient<{ message: string }>(endpoints.auth.forgotPassword, {
        method: 'POST',
        body: JSON.stringify(request),
        skipAuthRefresh: true,
        suppressAuthExpiredEvent: true,
      }),
    resetPassword: (request: ResetPasswordRequest) =>
      httpClient<{ message: string }>(endpoints.auth.resetPassword, {
        method: 'POST',
        body: JSON.stringify(request),
        skipAuthRefresh: true,
        suppressAuthExpiredEvent: true,
      }),
    logout: async () => {
      const revision = getAuthRevision()
      await withBrowserAuthCookieLock(async () => {
        if (revision !== getAuthRevision() || !isCurrentBrowserSession()) return
        await httpClient<unknown>(endpoints.auth.logout, {
          method: 'POST',
          skipAuthRefresh: true,
          suppressAuthExpiredEvent: true,
          body: JSON.stringify({}),
        })
      })
    },
    logoutAll: async () => {
      const revision = getAuthRevision()
      await withBrowserAuthCookieLock(async () => {
        if (revision !== getAuthRevision() || !isCurrentBrowserSession()) return
        await httpClient<unknown>(endpoints.auth.logoutAll, {
          method: 'POST', skipAuthRefresh: true,
        })
      })
    },
  },

  profile: {
    accountDeletionEligibility: async (signal?: AbortSignal) => {
      const result = await httpClient<unknown>(endpoints.profile.accountDeletion, { signal })
      const record = result.data as AnyRecord | null
      if (!record || typeof record.canDelete !== 'boolean' || !Array.isArray(record.blockers) || !record.blockers.every(item => typeof item === 'string')) {
        throw new Error(i18n.t('ui.accountDeletion.checkFailed'))
      }
      return { canDelete: record.canDelete, blockers: record.blockers as string[] }
    },
    deleteOwnAccount: async (request: { currentPassword: string; confirm: boolean }, signal?: AbortSignal) => {
      const result = await httpClient<void>(endpoints.profile.accountDeletion, {
        method: 'POST', body: JSON.stringify(request), signal,
        skipAuthRefresh: true, suppressAuthExpiredEvent: true,
      })
      if (result.statusCode !== 204) throw new Error(i18n.t('ui.accountDeletion.failed'))
      return result
    },
    requestEmailChange: (request: { newEmail: string; currentPassword: string }, signal?: AbortSignal) =>
      httpClient<void>(endpoints.profile.requestEmailChange, {
        method: 'POST', body: JSON.stringify(request), signal,
        skipAuthRefresh: true, suppressAuthExpiredEvent: true,
      }),
    confirmEmailChange: (token: string, signal?: AbortSignal) =>
      httpClient<void>(endpoints.profile.confirmEmailChange, {
        method: 'POST', body: JSON.stringify({ token }), signal,
        skipAuthRefresh: true, suppressAuthExpiredEvent: true,
      }),
    get: () =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.profile.get)
        return mapUserProfile(result.data as AnyRecord)
      }, null as UserProfile | null),
    update: (request: UpdateProfileRequest) => {
      const formData = new FormData()
      formData.set('Name', request.name)
      formData.set('Surname', request.surname)
      formData.set('Email', request.email)
      formData.set('Phone', request.phone)
      appendIfPresent(formData, 'FileId', request.fileId)

      return httpClient<unknown>(endpoints.profile.update, {
        method: 'PUT',
        body: formData,
      })
    },
  },

  userSessions: {
    list: () =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.userSessions.list)
        return asArray<AnyRecord>(result.data).map(mapUserSession)
      }, [] as UserSession[]),
    revoke: (sessionId: string) =>
      httpClient<unknown>(endpoints.userSessions.revoke(sessionId), {
        method: 'DELETE',
      }),
  },

  notifications: {
    list: async () => {
      const result = await httpClient<unknown>(endpoints.notifications.list)
      return asArray<AnyRecord>(result.data).map(mapNotification)
    },
    page: async (query: { pageNumber?: number; pageSize?: number } = {}, signal?: AbortSignal): Promise<PaginatedResponse<NotificationItem>> => {
      const pageNumber = Number.isSafeInteger(query.pageNumber) && query.pageNumber! > 0 ? query.pageNumber! : 1
      const pageSize = Number.isSafeInteger(query.pageSize) && query.pageSize! > 0 ? Math.min(query.pageSize!, 100) : 20
      const params = new URLSearchParams({ PageNumber: String(pageNumber), PageSize: String(pageSize) })
      const result = await httpClient<unknown>(`${endpoints.notifications.paged}?${params}`, { signal })
      const record = result.data as AnyRecord | null
      if (!record || !Array.isArray(record.items) || record.pageIndex !== pageNumber
        || !Number.isSafeInteger(record.totalPages) || Number(record.totalPages) < 0
        || !Number.isSafeInteger(record.totalCount) || Number(record.totalCount) < 0
        || typeof record.hasPreviousPage !== 'boolean' || typeof record.hasNextPage !== 'boolean'
        || record.items.length > pageSize || record.items.some(item => !item || typeof item !== 'object' || !(item.id || item.notificationId))) {
        throw new Error(i18n.t('ui.notifications.loadFailed'))
      }
      const page = asPaginated(record, mapNotification)
      const seen = new Set<string>()
      return { ...page, items: page.items.filter(item => { if (seen.has(item.id)) return false; seen.add(item.id); return true }) }
    },
    unreadCount: async (signal?: AbortSignal) => {
      const result = await httpClient<unknown>(endpoints.notifications.unreadCount, { signal })
      const record = (result.data && typeof result.data === 'object' ? result.data : {}) as AnyRecord
      return num(record.count)
    },
    markAsRead: (notificationId: string, signal?: AbortSignal) =>
      httpClient<unknown>(endpoints.notifications.markAsRead(notificationId), {
        method: 'POST',
        signal,
      }),
    markAllAsRead: (signal?: AbortSignal) =>
      httpClient<unknown>(endpoints.notifications.markAllAsRead, {
        method: 'POST',
        signal,
      }),
  },

  restaurants: {
    list: (query = '') => safe(() => listRestaurants(query), restaurants),
    page: (query = '') =>
      safe(async () => {
        const result = await httpClient<unknown>(`${endpoints.restaurants.adminList}${query}`)
        return asPaginated(result.data, mapRestaurant)
      }, {
        items: restaurants,
        pageIndex: 1,
        totalPages: 1,
        totalCount: restaurants.length,
        hasPreviousPage: false,
        hasNextPage: false,
      }),
    create: async (request: CreateRestaurantRequest) => {
      const formData = new FormData()
      formData.set('Location', request.location)
      appendIfPresent(formData, 'Latitude', request.latitude)
      appendIfPresent(formData, 'Longitude', request.longitude)
      appendIfPresent(formData, 'PlaceId', request.placeId)
      formData.set('Phone', request.phone)
      appendIfPresent(formData, 'RestaurantGroupId', request.restaurantGroupId)
      appendIfPresent(formData, 'RestaurantGroupName', request.restaurantGroupName)
      appendIfPresent(formData, 'RestaurantGroupLegalName', request.restaurantGroupLegalName)
      appendIfPresent(formData, 'RestaurantGroupEmail', request.restaurantGroupEmail)
      appendIfPresent(formData, 'BranchName', request.branchName)
      formData.set('CancellationWindowMinutes', String(request.cancellationWindowMinutes))
      formData.set('ReservationPreBlockMinutes', String(request.reservationPreBlockMinutes))
      formData.set('TableTurnoverBufferMinutes', String(request.tableTurnoverBufferMinutes))
      formData.set('NoShowGraceMinutes', String(request.noShowGraceMinutes))
      formData.set('PaymentHoldMinutes', String(request.paymentHoldMinutes))
      formData.set('RestaurantResponseMinutes', String(request.restaurantResponseMinutes))
      formData.set('ServiceFeePercent', String(request.serviceFeePercent))
      formData.set('StaffSettlementPeriod', String(request.staffSettlementPeriod))
      appendIfPresent(formData, 'TimeZone', request.timeZone)
      workingHoursRequest(request.workingHours ?? []).forEach((workingHour, index) => {
        formData.set(`WorkingHours[${index}].DayOfWeek`, String(workingHour.dayOfWeek))
        formData.set(`WorkingHours[${index}].OpensAt`, workingHour.opensAt)
        formData.set(`WorkingHours[${index}].ClosesAt`, workingHour.closesAt)
        formData.set(`WorkingHours[${index}].CloseDayOffset`, String(workingHour.closeDayOffset))
        if (workingHour.lastReservationArrivalAt != null) {
          formData.set(`WorkingHours[${index}].LastReservationArrivalAt`, workingHour.lastReservationArrivalAt)
          formData.set(`WorkingHours[${index}].LastReservationArrivalDayOffset`, String(workingHour.lastReservationArrivalDayOffset ?? 0))
        }
        formData.set(`WorkingHours[${index}].IsClosed`, String(workingHour.isClosed))
      })
      appendIfPresent(formData, 'DefaultWaiterTableLimit', request.defaultWaiterTableLimit)
      appendIfPresent(formData, 'Owner.Id', request.owner?.id)
      appendIfPresent(formData, 'Owner.SearchText', request.owner?.searchText)
      appendIfPresent(formData, 'Owner.Email', request.owner?.email)
      appendIfPresent(formData, 'Owner.Phone', request.owner?.phone)
      appendIfPresent(formData, 'Owner.FirstName', request.owner?.firstName)
      appendIfPresent(formData, 'Owner.LastName', request.owner?.lastName)
      request.fileIds?.forEach((fileId) => formData.append('FileIds', String(fileId)))
      const result = await httpClient<unknown>(endpoints.restaurants.create, {
        method: 'POST',
        body: formData,
      })
      return extractCreatedId(result.data)
    },
    adminDetail: (id: string) =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.restaurants.adminDetail(id))
        const record = result.data as AnyRecord
        return mapRestaurant((record.restaurant && typeof record.restaurant === 'object' ? record.restaurant : record) as AnyRecord)
      }, getRestaurant(id)),
    adminDetailForEdit: async (id: string) => {
      const result = await httpClient<unknown>(endpoints.restaurants.adminDetail(id))
      const record = result.data as AnyRecord
      return mapRestaurant((record.restaurant && typeof record.restaurant === 'object' ? record.restaurant : record) as AnyRecord)
    },
    update: (restaurantId: string, request: UpdateRestaurantRequest) =>
      httpClient<unknown>(endpoints.restaurants.update(restaurantId), {
        method: 'PUT',
        body: JSON.stringify({
          location: request.location,
          latitude: request.latitude ?? null,
          longitude: request.longitude ?? null,
          placeId: request.placeId ?? null,
          phone: request.phone,
          restaurantGroupId: request.restaurantGroupId ? Number(request.restaurantGroupId) : null,
          restaurantGroupName: request.restaurantGroupName,
          restaurantGroupLegalName: request.restaurantGroupLegalName,
          restaurantGroupEmail: request.restaurantGroupEmail,
          branchName: request.branchName,
          cancellationWindowMinutes: request.cancellationWindowMinutes,
          reservationPreBlockMinutes: request.reservationPreBlockMinutes,
          tableTurnoverBufferMinutes: request.tableTurnoverBufferMinutes,
          noShowGraceMinutes: request.noShowGraceMinutes,
          paymentHoldMinutes: request.paymentHoldMinutes,
          restaurantResponseMinutes: request.restaurantResponseMinutes,
          serviceFeePercent: request.serviceFeePercent,
          staffSettlementPeriod: request.staffSettlementPeriod,
          timeZone: request.timeZone || null,
          workingHours: workingHoursRequest(request.workingHours ?? []),
          defaultWaiterTableLimit: request.defaultWaiterTableLimit,
          reportDayStartHour: request.reportDayStartHour,
          expectedReportDayVersion: request.expectedReportDayVersion,
          fileIds: request.fileIds,
        }),
      }),
    setDepositRule: (restaurantId: string, date: string, amount: number) =>
      httpClient<unknown>(endpoints.restaurants.depositRule(restaurantId, date), {
        method: 'PUT',
        body: JSON.stringify({ amount }),
      }),
    removeDepositRule: (restaurantId: string, date: string) =>
      httpClient<unknown>(endpoints.restaurants.depositRule(restaurantId, date), {
        method: 'DELETE',
      }),
    deactivate: (restaurantId: string) =>
      httpClient<unknown>(endpoints.restaurants.deactivate(restaurantId), {
        method: 'PATCH',
      }),
    publicList: (query = '') =>
      safe(async () => {
        const result = await httpClient<unknown>(`${endpoints.restaurants.publicList}${query}`)
        return asArray<AnyRecord>(result.data).map(mapRestaurant)
      }, restaurants.filter((restaurant) => restaurant.isActive && restaurant.hasActiveContract)),
    publicPage: (query = '') =>
      safe(async () => {
        const result = await httpClient<unknown>(`${endpoints.restaurants.publicList}${query}`)
        return asPaginated(result.data, mapRestaurant)
      }, {
        items: restaurants.filter((restaurant) => restaurant.isActive && restaurant.hasActiveContract),
        pageIndex: 1,
        totalPages: 1,
        totalCount: restaurants.filter((restaurant) => restaurant.isActive && restaurant.hasActiveContract).length,
        hasPreviousPage: false,
        hasNextPage: false,
      }),
    detailStrict: async (id: string, signal?: AbortSignal) => {
      const result = await httpClient<unknown>(endpoints.restaurants.publicDetail(id), { signal })
      const restaurant = mapRestaurant(result.data as AnyRecord)
      if (restaurant.id !== id) throw new Error(i18n.t('ui.profileRead.failed'))
      return restaurant
    },
    detail: (id: string) =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.restaurants.publicDetail(id))
        return mapRestaurant(result.data as AnyRecord)
      }, getRestaurant(id)),
    geocode: async (address: string, limit = 5) => {
      const params = new URLSearchParams({ address, limit: String(limit) })
      const result = await httpClient<unknown>(`${endpoints.restaurants.geocode}?${params.toString()}`)
      const payload = result.data
      const records = Array.isArray(payload)
        ? payload
        : payload && typeof payload === 'object' && Array.isArray((payload as AnyRecord).items)
          ? (payload as AnyRecord).items
          : payload
            ? [payload]
            : []

      return asArray<AnyRecord>(records).map(mapGeocodeAddress)
    },
  },

  users: {
    list: () =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.users.adminList)
        return asArray<AnyRecord>(result.data).map(mapUserProfile)
      }, [] as UserProfile[]),
    updateRole: async (userId: string, roleId: number, restaurantId: string) => {
      const query = new URLSearchParams({ roleId: String(roleId), restaurantId })
      const result = await httpClient<unknown>(`${endpoints.users.updateRole(userId)}?${query.toString()}`, {
        method: 'PATCH',
      })
      return extractAuthTokens(result.data)
    },
    delete: (userId: string) =>
      httpClient<unknown>(endpoints.users.delete(userId), {
        method: 'DELETE',
      }),
  },

  workflow: {
    actions: (request: WorkflowActionsQuery) => safe(() => fetchWorkflowActions(request), [] as WorkflowAction[]),
    actionsStrict: fetchWorkflowActions,
    executeAction: <T = unknown>({ action, body }: WorkflowActionRequest) =>
      httpClient<T>(normalizeWorkflowActionEndpoint(action.endpoint), {
        method: action.httpMethod || 'POST',
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
    executeMultipartAction: ({ action, formData }: WorkflowMultipartActionRequest) =>
      httpClient<unknown>(normalizeWorkflowActionEndpoint(action.endpoint), {
        method: action.httpMethod || 'POST',
        body: formData,
      }),
  },

  restaurantGroups: {
    list: () =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.restaurantGroups.list)
        return asArray<AnyRecord>(result.data).map(mapRestaurantGroup)
      }, [] as RestaurantGroup[]),
    create: (request: CreateRestaurantGroupRequest) =>
      httpClient<unknown>(endpoints.restaurantGroups.create, {
        method: 'POST',
        body: JSON.stringify(request),
      }),
  },

  lookups: {
    roles: () =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.lookups.roles)
        return asArray<AnyRecord>(result.data).map(mapLookup)
      }, [] as LookupItem[]),
    itemStatuses: () =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.lookups.itemStatuses)
        return asArray<AnyRecord>(result.data).map(mapLookup)
      }, [] as LookupItem[]),
    units: () =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.lookups.units)
        return asArray<AnyRecord>(result.data).map(mapLookup)
      }, [
        { id: 1, code: 'kg', name: 'Kilogram' },
        { id: 2, code: 'g', name: 'Qram' },
        { id: 3, code: 'l', name: 'Litr' },
        { id: 4, code: 'ml', name: 'Millilitr' },
        { id: 5, code: 'pcs', name: 'Eded' },
      ] as LookupItem[]),
    inventoryMovementTypes: () =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.lookups.inventoryMovementTypes)
        return asArray<AnyRecord>(result.data).map(mapLookup)
      }, [
        { id: 1, code: 'Purchase', name: 'Alış' },
        { id: 2, code: 'ManualIncrease', name: 'Manual artım' },
        { id: 3, code: 'ManualDecrease', name: 'Manual azalma' },
        { id: 4, code: 'OrderConsumption', name: 'Sifariş sərfiyyatı' },
        { id: 5, code: 'Waste', name: 'İtki' },
        { id: 6, code: 'StockReturn', name: 'Stoka qaytarma' },
        { id: 7, code: 'Correction', name: 'Düzəliş' },
      ] as LookupItem[]),
    contractStatuses: () =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.lookups.contractStatuses)
        return asArray<AnyRecord>(result.data).map(mapLookup)
      }, [] as LookupItem[]),
    paymentPolicies: () =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.lookups.paymentPolicies)
        return asArray<AnyRecord>(result.data).map(mapLookup)
      }, [] as LookupItem[]),
    auditActions: () =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.lookups.auditActions)
        return asArray<AnyRecord>(result.data).map(mapLookup)
      }, [] as LookupItem[]),
    outboxStatuses: () =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.lookups.outboxStatuses)
        return asArray<AnyRecord>(result.data).map(mapLookup)
      }, [] as LookupItem[]),
    notificationChannels: () =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.lookups.notificationChannels)
        return asArray<AnyRecord>(result.data).map(mapLookup)
      }, [] as LookupItem[]),
  },

  files: {
    upload: async (file: File) => {
      const formData = new FormData()
      formData.set('File', file)

      const result = await httpClient<unknown>(endpoints.files.upload, {
        method: 'POST',
        body: formData,
      })
      return mapUploadedFile(result.data as AnyRecord)
    },
    metadata: async (fileId: string) => {
      const result = await httpClient<unknown>(endpoints.files.metadata(fileId))
      return mapUploadedFile(result.data as AnyRecord)
    },
    viewBlob: (fileUrl: string) => fetchProtectedBlob(fileUrl),
    downloadBlob: (fileUrl: string) => fetchProtectedBlob(fileUrl),
    delete: (fileId: string) =>
      httpClient<unknown>(endpoints.files.delete(fileId), {
        method: 'DELETE',
      }),
  },

  inventory: {
    list: (restaurantId: string, params: { search?: string; onlyLowStock?: boolean } = {}) =>
      safe(async () => {
        const suffix = buildInventoryQuery(params)
        const result = await httpClient<unknown>(`${endpoints.inventory.list(restaurantId)}${suffix}`)
        return asPaginated(result.data, (item) => mapInventoryItem(item, restaurantId)).items
      }, [] as InventoryItem[]),
    listPaginated: (restaurantId: string, params: InventoryQuery = {}) =>
      safe(async () => {
        const result = await httpClient<unknown>(`${endpoints.inventory.list(restaurantId)}${buildInventoryQuery(params)}`)
        return asPaginated(result.data, (item) => mapInventoryItem(item, restaurantId))
      }, emptyPaginated<InventoryItem>()),
    detail: (restaurantId: string, inventoryItemId: string) =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.inventory.detail(restaurantId, inventoryItemId))
        return mapInventoryItem(result.data as AnyRecord, restaurantId)
      }, null as InventoryItem | null),
    create: (restaurantId: string, request: CreateInventoryItemRequest) =>
      httpClient<unknown>(endpoints.inventory.create(restaurantId), {
        method: 'POST',
        body: JSON.stringify(request),
      }),
    update: (restaurantId: string, inventoryItemId: string, request: UpdateInventoryItemRequest) =>
      httpClient<unknown>(endpoints.inventory.update(restaurantId, inventoryItemId), {
        method: 'PUT',
        body: JSON.stringify(request),
      }),
    activate: (restaurantId: string, inventoryItemId: string) =>
      httpClient<unknown>(endpoints.inventory.activate(restaurantId, inventoryItemId), {
        method: 'PATCH',
      }),
    deactivate: (restaurantId: string, inventoryItemId: string) =>
      httpClient<unknown>(endpoints.inventory.deactivate(restaurantId, inventoryItemId), {
        method: 'PATCH',
      }),
    delete: (restaurantId: string, inventoryItemId: string) =>
      httpClient<unknown>(endpoints.inventory.delete(restaurantId, inventoryItemId), {
        method: 'DELETE',
      }),
    movements: (restaurantId: string, inventoryItemId: string) =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.inventory.movements(restaurantId, inventoryItemId))
        return asPaginated(result.data, (movement) => mapInventoryMovement(movement, restaurantId, inventoryItemId)).items
      }, [] as InventoryMovement[]),
    movementsPaginated: (restaurantId: string, inventoryItemId: string, params: InventoryMovementQuery = {}) =>
      safe(async () => {
        const result = await httpClient<unknown>(`${endpoints.inventory.movements(restaurantId, inventoryItemId)}${buildInventoryMovementQuery(params)}`)
        return asPaginated(result.data, (movement) => mapInventoryMovement(movement, restaurantId, inventoryItemId))
      }, emptyPaginated<InventoryMovement>()),
    createMovement: (restaurantId: string, inventoryItemId: string, request: CreateInventoryMovementRequest) =>
      httpClient<unknown>(endpoints.inventory.movements(restaurantId, inventoryItemId), {
        method: 'POST',
        body: JSON.stringify(request),
      }),
  },

  recipes: {
    list: (restaurantId: string, itemId: string) =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.recipes.list(restaurantId, itemId))
        return asArray<AnyRecord>(result.data).map((recipe) => mapRecipe(recipe, restaurantId, itemId))
      }, [] as Recipe[]),
    create: (restaurantId: string, itemId: string, request: CreateRecipeRequest) =>
      httpClient<unknown>(endpoints.recipes.create(restaurantId, itemId), {
        method: 'POST',
        body: JSON.stringify({
          inventoryItemId: Number(request.inventoryItemId),
          quantity: request.quantity,
          unitId: request.unitId,
        }),
      }),
    update: (restaurantId: string, itemId: string, recipeId: string, request: UpdateRecipeRequest) =>
      httpClient<unknown>(endpoints.recipes.update(restaurantId, itemId, recipeId), {
        method: 'PUT',
        body: JSON.stringify({
          inventoryItemId: Number(request.inventoryItemId),
          quantity: request.quantity,
          unitId: request.unitId,
          isActive: request.isActive,
        }),
      }),
    activate: (restaurantId: string, itemId: string, recipeId: string) =>
      httpClient<unknown>(endpoints.recipes.activate(restaurantId, itemId, recipeId), {
        method: 'PATCH',
      }),
    deactivate: (restaurantId: string, itemId: string, recipeId: string) =>
      httpClient<unknown>(endpoints.recipes.deactivate(restaurantId, itemId, recipeId), {
        method: 'PATCH',
      }),
    delete: (restaurantId: string, itemId: string, recipeId: string) =>
      httpClient<unknown>(endpoints.recipes.delete(restaurantId, itemId, recipeId), {
        method: 'DELETE',
      }),
  },

  contracts: {
    quote: async (restaurantId: string, request: ContractQuoteRequest, signal: AbortSignal) => {
      const result = await httpClient<unknown>(endpoints.contracts.quote(restaurantId), {
        method: 'POST', body: JSON.stringify(request), signal, cache: 'no-store', skipAuthRefresh: true, sessionEffects: 'none',
      })
      const pricing = parseContractPricing(result.data)
      if (result.success === false || !pricing) throw new Error(i18n.t('ui.packageCatalog.invalidQuote'))
      return pricing
    },
    list: (restaurantId: string) =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.contracts.list(restaurantId))
        return asArray<AnyRecord>(result.data).map((contract) => mapContract(contract, restaurantId))
      }, contracts.filter((contract) => contract.restaurantId === restaurantId)),
    records: (query: ContractRecordQuery = {}) =>
      safe(() => fetchContractRecords(query), contracts.map((contract) => ({ contract, restaurantName: contract.restaurantId }))),
    get: (contractId: string, restaurantId?: string) =>
      safe(async () => {
        const records = await fetchContractRecords(restaurantId ? { restaurantId } : {})
        return records.find((entry) => entry.contract.id === contractId) ?? null
      }, null),
    listAll: () =>
      safe(async () => {
        const records = await fetchContractRecords()
        return records.map((entry) => contractRow(entry.contract, entry.restaurantName))
      }, getAdminRows('contracts')),
    create: async (restaurantId: string, request: CreateContractRequest) => {
      const result = await httpClient<unknown>(endpoints.contracts.create(restaurantId), {
        method: 'POST',
        body: JSON.stringify(request),
      })
      return extractCreatedId(result.data)
    },
    update: (restaurantId: string, contractId: string, request: UpdateContractRequest) =>
      httpClient<unknown>(endpoints.contracts.update(restaurantId, contractId), {
        method: 'PUT',
        body: JSON.stringify(request),
      }),
    active: (restaurantId: string) =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.contracts.active(restaurantId))
        return mapContract(result.data as AnyRecord, restaurantId)
      }, null as RestaurantContract | null),
    actions: (restaurantId: string, contractId: string) =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.contracts.actions(restaurantId, contractId))
        return asArray<AnyRecord>(result.data).map(mapWorkflowAction)
      }, [] as WorkflowAction[]),
    executeAction: ({ action, body }: WorkflowActionRequest) =>
      httpClient<unknown>(normalizeWorkflowActionEndpoint(action.endpoint), {
        method: action.httpMethod || 'POST',
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
    sendForSignature: (restaurantId: string, contractId: string) =>
      httpClient<unknown>(endpoints.contracts.sendForSignature(restaurantId, contractId), {
        method: 'POST',
      }),
    approve: (restaurantId: string, contractId: string, request: ApproveContractRequest) =>
      httpClient<unknown>(endpoints.contracts.approve(restaurantId, contractId), {
        method: 'POST',
        body: JSON.stringify({
          restaurantId: Number(restaurantId),
          contractId: Number(contractId),
          hasAcceptedContractTerms: request.hasAcceptedContractTerms,
          acceptanceText: request.acceptanceText,
        }),
      }),
    activate: (restaurantId: string, contractId: string) =>
      httpClient<unknown>(endpoints.contracts.activate(restaurantId, contractId), {
        method: 'POST',
      }),
    terminate: (restaurantId: string, contractId: string) =>
      httpClient<unknown>(endpoints.contracts.terminate(restaurantId, contractId), {
        method: 'POST',
      }),
    hasActiveContract: (restaurantId: string) =>
      contracts.some((contract) => contract.restaurantId === restaurantId && contract.status === 'Active'),
  },

  tables: {
    listStrict: async (restaurantId: string) => {
      const result = await httpClient<unknown>(endpoints.tables.list(restaurantId))
      return asArray<AnyRecord>(result.data).map((table) => mapTable(table, restaurantId))
    },
    list: (restaurantId: string) =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.tables.list(restaurantId))
        return asArray<AnyRecord>(result.data).map((table) => mapTable(table, restaurantId))
      }, tables.filter((table) => table.restaurantId === restaurantId)),
    listPublicStrict: async (restaurantId: string, signal?: AbortSignal) => {
      const result = await httpClient<unknown>(endpoints.publicRestaurant.tables(restaurantId), { signal })
      if (!Array.isArray(result.data)) throw new Error(i18n.t('ui.profileRead.failed'))
      const records = result.data.map(table => mapTable(table as AnyRecord, restaurantId))
      if (records.some(table => table.restaurantId !== restaurantId || !/^[1-9]\d*$/.test(table.id))) throw new Error(i18n.t('ui.profileRead.failed'))
      return records
    },
    listPublic: (restaurantId: string) =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.publicRestaurant.tables(restaurantId))
        return asArray<AnyRecord>(result.data).map((table) => mapTable(table, restaurantId))
      }, tables.filter((table) => table.restaurantId === restaurantId && table.isPublic)),
    listAvailable: async (restaurantId: string, guestCount: number) => {
      const tableList = await ecafeApi.tables.listPublic(restaurantId)
      return tableList.filter((table) => table.capacity >= guestCount)
    },
    checkAvailability: async (restaurantId: string, reservedAt: string, signal?: AbortSignal) => {
      return safe(async () => {
        const result = await httpClient<unknown>(endpoints.publicRestaurant.tableAvailability(restaurantId, reservedAt), { signal })
        const data = result.data && typeof result.data === 'object' ? result.data as AnyRecord : { tables: result.data }
        return mapTableAvailability(data, restaurantId, reservedAt)
      }, {
        reservedAt,
        reservationPreBlockMinutes: 0,
        tableTurnoverBufferMinutes: 0,
        messageCode: 'AvailabilityUnavailable',
        message: 'Masa əlçatanlığı hazırda yoxlanıla bilmir.',
        isRestaurantOpen: false,
        hasAvailableTable: false,
        availableCount: 0,
        tables: [],
      })
    },
    listAvailableForReservation: async (restaurantId: string, reservedAt: string) => {
      return safe(async () => {
        const result = await httpClient<unknown>(endpoints.publicRestaurant.availableTables(restaurantId, reservedAt))
        return asArray<AnyRecord>(result.data).map((table) => mapTable(table, restaurantId))
      }, [])
    },
    create: (restaurantId: string, request: CreateTableRequest) => {
      const formData = new FormData()
      formData.set('TableNo', request.tableNo)
      formData.set('Name', request.name)
      formData.set('Capacity', String(request.capacity))
      appendTranslations(formData, request.translations)

      return httpClient<unknown>(endpoints.tables.create(restaurantId), {
        method: 'POST',
        body: formData,
      })
    },
    update: (restaurantId: string, tableId: string, request: UpdateTableRequest) =>
      httpClient<unknown>(endpoints.tables.update(restaurantId, tableId), {
        method: 'PUT',
        body: JSON.stringify({
          tableNo: Number(request.tableNo),
          name: request.name,
          capacity: request.capacity,
          isActive: request.isActive,
          translations: request.translations,
        }),
      }),
    copy: (restaurantId: string, tableId: string, request: CopyTableRequest) =>
      httpClient<unknown>(endpoints.tables.copy(restaurantId, tableId), {
        method: 'POST',
        body: JSON.stringify({
          tableNo: request.tableNo ? Number(request.tableNo) : null,
          name: request.name?.trim() || null,
          copyCount: request.copyCount ? Number(request.copyCount) : 1,
          copies: request.copies?.map((copy) => ({
            tableNo: copy.tableNo ? Number(copy.tableNo) : null,
            name: copy.name?.trim() || null,
          })) ?? [],
        }),
      }),
    activate: (restaurantId: string, tableId: string) =>
      httpClient<unknown>(endpoints.tables.activate(restaurantId, tableId), {
        method: 'PATCH',
      }),
    deactivate: (restaurantId: string, tableId: string) =>
      httpClient<unknown>(endpoints.tables.deactivate(restaurantId, tableId), {
        method: 'PATCH',
      }),
    delete: (restaurantId: string, tableId: string) =>
      httpClient<unknown>(endpoints.tables.delete(restaurantId, tableId), {
        method: 'DELETE',
      }),
  },

  staff: {
    byRestaurant: (restaurantId: string) =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.staff.list(restaurantId))
        return asArray<AnyRecord>(result.data).map((member) => mapStaff(member, restaurantId))
      }, staff.filter((member) => member.restaurantId === restaurantId)),
    detail: (restaurantId: string, staffId: string) =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.staff.detail(restaurantId, staffId))
        return mapStaff(result.data as AnyRecord, restaurantId)
      }, staff.find((member) => member.restaurantId === restaurantId && member.id === staffId) ?? null),
    waiters: (restaurantId: string) =>
      safe(async () => {
        const result = await httpClient<unknown>(endpoints.publicRestaurant.staff(restaurantId))
        return asArray<AnyRecord>(result.data)
          .map((member) => mapStaff(member, restaurantId))
          .filter((member) => member.role === 'Waiter' && member.status !== 'Inactive')
      }, staff.filter((member) => member.restaurantId === restaurantId && member.role === 'Waiter' && member.status !== 'Inactive')),
    list: () => staff,
    create: (request: CreateStaffRequest) => {
      const formData = new FormData()
      formData.set('Name', request.name)
      formData.set('Surname', request.surname)
      formData.set('Email', request.email)
      formData.set('Phone', request.phone)
      formData.set('IsActive', String(request.isActive))
      formData.set('RestaurantId', request.restaurantId)
      formData.set('RoleId', String(request.roleId))
      appendIfPresent(formData, 'FileId', request.fileId)
      appendIfPresent(formData, 'ServiceFeePercent', request.serviceFeePercent)
      appendIfPresent(formData, 'MaxActiveTableCount', request.maxActiveTableCount)

      return httpClient<unknown>(endpoints.users.create, {
        method: 'POST',
        body: formData,
      })
    },
    update: (restaurantId: string, staffId: string, request: UpdateStaffRequest) => {
      const formData = new FormData()
      formData.set('Name', request.name)
      formData.set('Surname', request.surname)
      formData.set('Email', request.email)
      formData.set('Phone', request.phone)
      formData.set('IsActive', String(request.isActive))
      appendIfPresent(formData, 'FileId', request.fileId)
      appendIfPresent(formData, 'ServiceFeePercent', request.serviceFeePercent)
      appendIfPresent(formData, 'MaxActiveTableCount', request.maxActiveTableCount)

      return httpClient<unknown>(endpoints.staff.update(restaurantId, staffId), {
        method: 'PUT',
        body: formData,
      })
    },
    deactivate: (restaurantId: string, staffId: string) =>
      httpClient<unknown>(endpoints.staff.deactivate(restaurantId, staffId), {
        method: 'PATCH',
      }),
    activate: (restaurantId: string, staffId: string) =>
      httpClient<unknown>(endpoints.staff.activate(restaurantId, staffId), {
        method: 'PATCH',
      }),
    delete: (staffId: string) =>
      httpClient<unknown>(endpoints.users.delete(staffId), {
        method: 'DELETE',
      }),
  },

  menu: {
    publicMenu: (restaurantId: string) => safe(() => fetchPublicMenu(restaurantId), fallbackPublicMenu(restaurantId)),
    publicMenuStrict: fetchPublicMenu,
    publicCategories: (restaurantId: string) =>
      safe(async () => {
        const menu = await fetchPublicMenu(restaurantId)
        return menu.categories
      }, fallbackPublicMenu(restaurantId).categories),
    categories: (restaurantId: string) =>
      safe(() => emptyListOnCategoryEmpty(async () => {
        const result = await httpClient<unknown>(endpoints.menu.categories(restaurantId))
        return asArray<AnyRecord>(result.data).map((category) => mapCategory(category, restaurantId))
      }), menuCategories.filter((category) => category.restaurantId === restaurantId && category.isActive)),
    items: (restaurantId: string) =>
      safe(async () => {
        const menu = await fetchPublicMenu(restaurantId)
        return menu.items
      }, menuItems.filter((item) => item.restaurantId === restaurantId && item.isActive)),
    adminItems: (restaurantId: string) =>
      safe(async () => {
        const query = `?restaurantId=${encodeURIComponent(restaurantId)}`
        const result = await httpClient<unknown>(`${endpoints.menu.items}${query}`)
        return asPaginated(result.data, (item) => mapMenuItem(item, restaurantId)).items
      }, menuItems.filter((item) => item.restaurantId === restaurantId)),
    createCategory: (restaurantId: string, request: CreateCategoryRequest) => {
      const formData = new FormData()
      formData.set('Name', request.name)
      appendIfPresent(formData, 'SortOrder', request.sortOrder)
      appendTranslations(formData, request.translations)

      return httpClient<unknown>(endpoints.menu.createCategory(restaurantId), {
        method: 'POST',
        body: formData,
      })
    },
    updateCategory: async (restaurantId: string, categoryId: string, request: UpdateCategoryRequest) => {
      const result = await httpClient<unknown>(endpoints.menu.updateCategory(restaurantId, categoryId), {
        method: 'PUT',
        body: JSON.stringify({
          name: request.name,
          sortOrder: request.sortOrder,
          isActive: request.isActive,
          translations: request.translations,
        }),
      })

      return mapCategory(result.data as AnyRecord, restaurantId)
    },
    activateCategory: async (restaurantId: string, categoryId: string) => {
      const result = await httpClient<unknown>(endpoints.menu.activateCategory(restaurantId, categoryId), {
        method: 'PATCH',
      })

      return mapCategory(result.data as AnyRecord, restaurantId)
    },
    deactivateCategory: async (restaurantId: string, categoryId: string) => {
      const result = await httpClient<unknown>(endpoints.menu.deactivateCategory(restaurantId, categoryId), {
        method: 'PATCH',
      })

      return mapCategory(result.data as AnyRecord, restaurantId)
    },
    deleteCategory: async (restaurantId: string, categoryId: string) => {
      const result = await httpClient<unknown>(endpoints.menu.deleteCategory(restaurantId, categoryId), {
        method: 'DELETE',
      })

      return mapCategory(result.data as AnyRecord, restaurantId)
    },
    createItem: (restaurantId: string, request: CreateMenuItemRequest) => {
      const formData = new FormData()
      formData.set('CategoryId', request.categoryId)
      formData.set('StatusId', String(request.statusId))
      formData.set('Name', request.name)
      formData.set('Description', request.description)
      formData.set('BasePrice', String(request.basePrice))
      formData.set('IsAvailable', String(request.isAvailable))
      appendIfPresent(formData, 'UnavailableReason', request.unavailableReason)
      appendIfPresent(formData, 'FileId', request.fileId)
      appendTranslations(formData, request.translations)

      return httpClient<unknown>(endpoints.menu.createItem(restaurantId), {
        method: 'POST',
        body: formData,
      })
    },
    updateItem: (restaurantId: string, itemId: string, request: UpdateMenuItemRequest) => {
      const formData = new FormData()
      formData.set('CategoryId', request.categoryId)
      formData.set('StatusId', String(request.statusId))
      formData.set('Name', request.name)
      formData.set('Description', request.description)
      formData.set('BasePrice', String(request.basePrice))
      formData.set('IsAvailable', String(request.isAvailable))
      formData.set('SalesCount', String(request.salesCount ?? 0))
      appendIfPresent(formData, 'UnavailableReason', request.unavailableReason)
      appendIfPresent(formData, 'FileId', request.fileId)
      if (request.translations?.length === 0) formData.set('ClearTranslations', 'true')
      appendTranslations(formData, request.translations)

      return httpClient<unknown>(endpoints.menu.updateItem(restaurantId, itemId), {
        method: 'PUT',
        body: formData,
      })
    },
    deactivateItem: (restaurantId: string, itemId: string) =>
      httpClient<unknown>(endpoints.menu.deactivateItem(restaurantId, itemId), {
        method: 'PATCH',
      }),
    deleteItem: (restaurantId: string, itemId: string) =>
      httpClient<unknown>(endpoints.menu.deleteItem(restaurantId, itemId), {
        method: 'DELETE',
      }),
  },

  tableSessions: {
    walkInTables: async (restaurantId: string, peopleCount: number, pageNumber: number, signal?: AbortSignal) => {
      if (!Number.isSafeInteger(peopleCount) || peopleCount < 1 || peopleCount > 100 || !Number.isSafeInteger(pageNumber) || pageNumber < 1) throw new Error(i18n.t('ui.walkIn.requestInvalid'))
      const query = new URLSearchParams({ peopleCount: String(peopleCount), pageNumber: String(pageNumber), pageSize: '20' })
      const result = await httpClient<unknown>(`${endpoints.tableSessions.walkInTables(restaurantId)}?${query}`, { signal })
      const page = asPaginated(result.data, record => {
        const option: WalkInTableOptionResponse = { tableId: num(record.tableId), tableNo: num(record.tableNo), tableName: record.tableName == null ? null : str(record.tableName), capacity: num(record.capacity), mustVacateAt: str(record.mustVacateAt), timeZone: str(record.timeZone) }
        if (!Number.isSafeInteger(option.tableId) || option.tableId <= 0 || !Number.isSafeInteger(option.capacity) || option.capacity < peopleCount || !Number.isFinite(Date.parse(option.mustVacateAt)) || !/(Z|[+-]\d{2}:\d{2})$/i.test(option.mustVacateAt) || !option.timeZone) throw new Error(i18n.t('ui.walkIn.invalidResponse'))
        try { new Intl.DateTimeFormat('en', { timeZone: option.timeZone }) } catch { throw new Error(i18n.t('ui.walkIn.invalidResponse')) }
        return option
      })
      if (page.pageIndex !== pageNumber || page.items.length > 20 || new Set(page.items.map(item => item.tableId)).size !== page.items.length) throw new Error(i18n.t('ui.walkIn.invalidResponse'))
      return page
    },
    openWalkIn: async (restaurantId: string, request: OpenWalkInRequest, signal?: AbortSignal) => {
      const result = await httpClient<unknown>(endpoints.tableSessions.openWalkIn(restaurantId), { method: 'POST', signal, body: JSON.stringify({ requestId: request.requestId, tableId: request.tableId, peopleCount: request.peopleCount, expectedMustVacateAt: request.expectedMustVacateAt, customerConsent: request.customerConsent }) })
      return mapWaiterTableSession((result.data || {}) as AnyRecord)
    },
    completeWalkIn: async (restaurantId: string, sessionId: number) => {
      const result = await httpClient<unknown>(endpoints.tableSessions.completeWalkIn(restaurantId, sessionId), { method: 'POST' })
      return mapWaiterTableSession((result.data || {}) as AnyRecord)
    },
    completeWalkInForRestaurant: async (restaurantId: string, sessionId: number) => {
      const result = await httpClient<unknown>(endpoints.tableSessions.completeWalkInForRestaurant(restaurantId, sessionId), { method: 'POST' })
      return mapWaiterTableSession((result.data || {}) as AnyRecord)
    },
    getBill: async (sessionId: number, signal?: AbortSignal) =>
      (await httpClient<SessionBillResponse>(endpoints.tableSessions.bill(sessionId), { signal })).data,
    checkoutBill: async (sessionId: number, key: string) =>
      (await httpClient<SessionBillPaymentResponse>(endpoints.tableSessions.billCheckout(sessionId), {
        method: 'POST', headers: { 'Idempotency-Key': key },
      })).data,
    refreshBillPayment: async (sessionId: number, paymentId: number) =>
      (await httpClient<SessionBillPaymentResponse>(endpoints.tableSessions.billPaymentRefresh(sessionId, paymentId), {
        method: 'POST',
      })).data,
    setBillTestOutcome: async (sessionId: number, paymentId: number, outcome: 'Pending' | 'Succeeded' | 'Failed' | 'Cancelled') =>
      (await httpClient<SessionBillPaymentResponse>(endpoints.tableSessions.billPaymentTestOutcome(sessionId, paymentId), {
        method: 'POST', body: JSON.stringify({ outcome }),
      })).data,
    listCloseReviews: async (restaurantId: string, pageNumber: number, pageSize = 20) => {
      const query = new URLSearchParams({ PageNumber: String(pageNumber), PageSize: String(pageSize) })
      const result = await httpClient<unknown>(`${endpoints.tableSessions.closeReviews(restaurantId)}?${query}`)
      return asPaginated(result.data, mapWaiterTableSession)
    },
    // Menecerin davam qərarı sessiyanı bağlamır; növbəti yoxlama vaxtını server saxlayır.
    continueService: async (restaurantId: string, sessionId: number, reviewAgainAt: string, reason: string) => {
      const result = await httpClient<unknown>(endpoints.tableSessions.continueService(restaurantId, sessionId), {
        method: 'POST', body: JSON.stringify({ reviewAgainAt, reason: reason.trim() }),
      })
      return mapWaiterTableSession(result.data as AnyRecord)
    },
    listMine: async (restaurantId: string, pageNumber: number, pageSize = 20) => {
      const query = new URLSearchParams({ PageNumber: String(pageNumber), PageSize: String(pageSize) })
      const result = await httpClient<unknown>(`${endpoints.tableSessions.mine(restaurantId)}?${query}`)
      return asPaginated(result.data, mapWaiterTableSession)
    },
    listReadyOrders: async (restaurantId: string, pageNumber: number, pageSize = 20) => {
      const query = new URLSearchParams({ PageNumber: String(pageNumber), PageSize: String(pageSize) })
      const result = await httpClient<unknown>(`${endpoints.tableSessions.readyOrders(restaurantId)}?${query}`)
      return asPaginated(result.data, mapWaiterReadyOrder)
    },
    getMineById: async (restaurantId: string, sessionId: number) => {
      const result = await httpClient<unknown>(endpoints.tableSessions.mineDetail(restaurantId, sessionId))
      const record = result.data && typeof result.data === 'object' ? result.data as AnyRecord : {}
      return mapWaiterTableSession(record)
    },
    listOrders: async (restaurantId: string, sessionId: number, pageNumber: number, pageSize = 20) => {
      const query = new URLSearchParams({ PageNumber: String(pageNumber), PageSize: String(pageSize) })
      const result = await httpClient<unknown>(`${endpoints.tableSessions.orders(restaurantId, sessionId)}?${query}`)
      return asPaginated(result.data, mapSessionOrder)
    },
    getOrder: async (restaurantId: string, sessionId: number, orderId: number, signal?: AbortSignal) => {
      const result = await httpClient<unknown>(endpoints.tableSessions.orderDetail(restaurantId, sessionId, orderId), signal ? { signal, cache: 'no-store', skipAuthRefresh: true, sessionEffects: 'none' } : undefined)
      return mapSessionOrder(result.data as AnyRecord)
    },
    createOrder: async (restaurantId: string, sessionId: number, key: string, payload: string) => {
      const result = await httpClient<unknown>(endpoints.tableSessions.orders(restaurantId, sessionId), {
        method: 'POST',
        headers: { 'Idempotency-Key': key },
        body: payload,
      })
      return mapSessionOrder(result.data as AnyRecord)
    },
    sendOrderToKitchen: async (restaurantId: string, sessionId: number, orderId: number) => {
      const result = await httpClient<unknown>(endpoints.tableSessions.sendOrderToKitchen(restaurantId, sessionId, orderId), {
        method: 'POST',
      })
      return mapSessionOrder(result.data as AnyRecord)
    },
    markOrderReady: async (restaurantId: string, sessionId: number, orderId: number, signal: AbortSignal) => {
      const result = await httpClient<unknown>(endpoints.tableSessions.markOrderReady(restaurantId, sessionId, orderId), {
        method: 'POST', signal, skipAuthRefresh: true, sessionEffects: 'none',
      })
      return mapSessionOrder(result.data as AnyRecord)
    },
    serveOrder: async (restaurantId: string, sessionId: number, orderId: number) => {
      const result = await httpClient<unknown>(endpoints.tableSessions.serveOrder(restaurantId, sessionId, orderId), {
        method: 'POST',
      })
      return mapSessionOrder(result.data as AnyRecord)
    },
    cancelOrder: async (restaurantId: string, sessionId: number, orderId: number, reason: string) => {
      const result = await httpClient<unknown>(endpoints.tableSessions.cancelOrder(restaurantId, sessionId, orderId), {
        method: 'POST', body: JSON.stringify({ reason: reason.trim() }),
      })
      return mapSessionOrder(result.data as AnyRecord)
    },
    cancelOrderItems: async (restaurantId: string, sessionId: number, orderId: number, body: CancelOrderItemsRequest) => {
      const result = await httpClient<unknown>(endpoints.tableSessions.cancelOrderItems(restaurantId, sessionId, orderId), {
        method: 'POST', body: JSON.stringify({ requestId: body.requestId, reason: body.reason, items: body.items.map(({ orderItemId, quantity }) => ({ orderItemId, quantity })) }),
      })
      return mapSessionOrder(result.data as AnyRecord)
    },
    requestCancellation: async (restaurantId: string, sessionId: number, orderId: number, reason: string) => {
      const result = await httpClient<unknown>(endpoints.tableSessions.cancellationRequest(restaurantId, sessionId, orderId), {
        method: 'POST', body: JSON.stringify({ reason: reason.trim() }),
      })
      return mapSessionOrder(result.data as AnyRecord)
    },
    forwardCancellationRequest: async (restaurantId: string, sessionId: number, orderId: number) => {
      const result = await httpClient<unknown>(endpoints.tableSessions.forwardCancellationRequest(restaurantId, sessionId, orderId), { method: 'POST' })
      return mapSessionOrder(result.data as AnyRecord)
    },
  },

  customerTableSessions: {
    listMine: async (pageNumber: number, pageSize = 20, signal?: AbortSignal) => {
      const query = new URLSearchParams({ PageNumber: String(pageNumber), PageSize: String(pageSize) })
      const result = await httpClient<unknown>(`${endpoints.customerTableSessions.mine}?${query}`, { signal })
      return asPaginated(result.data, mapCustomerTableSession)
    },
    getById: async (sessionId: number, signal?: AbortSignal) => {
      const result = await httpClient<unknown>(endpoints.customerTableSessions.detail(sessionId), { signal })
      return mapCustomerTableSession(result.data as AnyRecord)
    },
    listOrders: async (sessionId: number, pageNumber: number, pageSize = 20, signal?: AbortSignal) => {
      const query = new URLSearchParams({ PageNumber: String(pageNumber), PageSize: String(pageSize) })
      const result = await httpClient<unknown>(`${endpoints.customerTableSessions.orders(sessionId)}?${query}`, { signal })
      return asPaginated(result.data, mapCustomerSessionOrder)
    },
    getOrder: async (sessionId: number, orderId: number, signal?: AbortSignal) => {
      const result = await httpClient<unknown>(endpoints.customerTableSessions.orderDetail(sessionId, orderId), { signal })
      return mapCustomerSessionOrder(result.data as AnyRecord)
    },
    createOrder: async (sessionId: number, key: string, payload: string) => {
      const result = await httpClient<unknown>(endpoints.customerTableSessions.orders(sessionId), {
        method: 'POST', headers: { 'Idempotency-Key': key }, body: payload,
      })
      return mapCustomerSessionOrder(result.data as AnyRecord)
    },
    cancelOrder: async (sessionId: number, orderId: number, reason: string) => {
      const result = await httpClient<unknown>(endpoints.customerTableSessions.cancelOrder(sessionId, orderId), {
        method: 'POST', body: JSON.stringify({ reason: reason.trim() }),
      })
      return mapCustomerSessionOrder(result.data as AnyRecord)
    },
    cancelOrderItems: async (sessionId: number, orderId: number, body: CancelOrderItemsRequest) => {
      const result = await httpClient<unknown>(endpoints.customerTableSessions.cancelOrderItems(sessionId, orderId), {
        method: 'POST', body: JSON.stringify({ requestId: body.requestId, reason: body.reason, items: body.items.map(({ orderItemId, quantity }) => ({ orderItemId, quantity })) }),
      })
      return mapCustomerSessionOrder(result.data as AnyRecord)
    },
    requestCancellation: async (sessionId: number, orderId: number, reason: string) => {
      const result = await httpClient<unknown>(endpoints.customerTableSessions.cancellationRequest(sessionId, orderId), {
        method: 'POST', body: JSON.stringify({ reason: reason.trim() }),
      })
      return mapCustomerSessionOrder(result.data as AnyRecord)
    },
  },

  kitchen: {
    listOrders: async (restaurantId: string, pageNumber: number, pageSize = 20, statusId: number | null = null, signal?: AbortSignal) => {
      const query = new URLSearchParams({ PageNumber: String(pageNumber), PageSize: String(pageSize) })
      if (statusId !== null) query.set('statusId', String(statusId))
      const result = await httpClient<unknown>(`${endpoints.kitchen.orders(restaurantId)}?${query}`, { signal })
      return asPaginated(result.data, mapKitchenOrder)
    },
    progressOrder: async (restaurantId: string, orderId: number, action: KitchenProgressAction) => {
      const result = await httpClient<unknown>(endpoints.kitchen.orderAction(restaurantId, orderId, action), { method: 'POST' })
      return mapKitchenOrder(result.data as AnyRecord)
    },
    getCancellationRequest: async (restaurantId: string, orderId: number, signal?: AbortSignal) => {
      const result = await httpClient<unknown>(endpoints.kitchen.cancellationRequest(restaurantId, orderId), { signal })
      return mapKitchenOrder(result.data as AnyRecord)
    },
    getCancellationStockReturn: async (restaurantId: string, orderId: number, signal?: AbortSignal) => {
      const result = await httpClient<unknown>(endpoints.kitchen.cancellationStockReturn(restaurantId, orderId), { signal })
      return mapKitchenStockReturnPreview(result.data, orderId)
    },
    decideCancellationRequest: async (restaurantId: string, orderId: number, approved: boolean, reason: string, selection: CancellationStockReturnSelection | null) => {
      if (approved && !selection) throw new Error('An explicit stock return decision is required')
      const result = await httpClient<unknown>(endpoints.kitchen.cancellationDecision(restaurantId, orderId), {
        method: 'POST', body: JSON.stringify(approved ? {
          approved, reason: reason.trim(), stockReturnMode: selection!.mode,
          ...(selection!.mode === 3 ? { stockReturns: selection!.stockReturns } : {}),
        } : { approved, reason: reason.trim() }),
      })
      return mapKitchenOrder(result.data as AnyRecord)
    },
  },

  reservations: {
    list: () => reservations,
    listMine: async (query: ReservationQuery = {}) => {
      const result = await httpClient<unknown>(appendReservationQuery(endpoints.reservations.my, query))
      return asPaginated(result.data, mapReservationResponse)
    },
    listForRestaurant: async (restaurantId: string, query: RestaurantReservationQuery = {}) => {
      const result = await httpClient<unknown>(appendReservationQuery(endpoints.reservations.restaurantList(restaurantId), query))
      return asPaginated(result.data, mapReservationResponse)
    },
    listForService: async (restaurantId: string, query: RestaurantReservationQuery = {}) => {
      const result = await httpClient<unknown>(appendReservationQuery(endpoints.reservations.restaurantService(restaurantId), query))
      return asPaginated(result.data, (record): ReservationServiceItemResponse => ({
        id: num(record.id),
        restaurantId: num(record.restaurantId),
        tableId: num(record.tableId),
        tableName: str(record.tableName),
        customerName: str(record.customerName),
        peopleCount: num(record.peopleCount),
        statusId: num(record.statusId),
        reservedAt: str(record.reservedAt),
        timeZone: str(record.timeZone) || null,
        noShowDeadlineAt: str(record.noShowDeadlineAt),
        mustVacateAt: str(record.mustVacateAt) || null,
        arrivedAt: str(record.arrivedAt) || null,
        seatedAt: str(record.seatedAt) || null,
        tableSessionId: record.tableSessionId == null ? null : num(record.tableSessionId),
        requiresSessionCloseReview: bool(record.requiresSessionCloseReview),
        sessionCloseReviewDueAt: str(record.sessionCloseReviewDueAt) || null,
        sessionCloseReviewConfirmedAt: str(record.sessionCloseReviewConfirmedAt) || null,
        canCompleteSession: bool(record.canCompleteSession),
        waitingSinceAt: str(record.waitingSinceAt) || null,
        waitingMinutes: num(record.waitingMinutes),
        serviceDelayMinutes: num(record.serviceDelayMinutes),
        isWaitingOverdue: bool(record.isWaitingOverdue),
        requiresReceptionReview: bool(record.requiresReceptionReview),
      }))
    },
    getById: async (reservationId: string) => {
      const result = await httpClient<unknown>(endpoints.reservations.getById(reservationId))
      const data = result.data && typeof result.data === 'object' ? result.data as AnyRecord : {}
      return mapReservationResponse(data)
    },
    getHistory: async (reservationId: string) => {
      const result = await httpClient<unknown>(endpoints.reservations.history(reservationId))
      const data = result.data && typeof result.data === 'object' ? result.data as AnyRecord : {}
      return mapReservationHistoryResponse(data)
    },
    getRefund: async (reservationId: string): Promise<ReservationRefundResponse | null> => {
      const result = await httpClient<ReservationRefundResponse | null>(endpoints.reservations.refund(reservationId))
      return result.data ?? null
    },
    getRefundForRestaurant: async (restaurantId: string, reservationId: string): Promise<ReservationRefundResponse | null> => {
      const result = await httpClient<ReservationRefundResponse | null>(
        endpoints.reservations.restaurantRefund(restaurantId, reservationId),
      )
      return result.data ?? null
    },
    getForRestaurant: async (restaurantId: string, reservationId: string) => {
      const result = await httpClient<unknown>(endpoints.reservations.restaurantDetail(restaurantId, reservationId))
      const data = result.data && typeof result.data === 'object' ? result.data as AnyRecord : {}
      return mapReservationResponse(data)
    },
    recordDeparture: async (restaurantId: string, reservationId: string, reasonCode: 1 | 2, reason: string) =>
      (await httpClient<ReservationActionResponse>(endpoints.reservations.departure(restaurantId, reservationId), {
        method: 'POST', body: JSON.stringify({ reasonCode, reason }),
      })).data,
    changeTable: async (restaurantId: string, reservationId: string, tableId: number) =>
      (await httpClient<ReservationActionResponse>(endpoints.reservations.tableChange(restaurantId, reservationId), {
        method: 'POST', body: JSON.stringify({ tableId, customerConsent: true }),
      })).data,
    completeSession: async (restaurantId: string, reservationId: string) => {
      const result = await httpClient<unknown>(endpoints.reservations.complete(restaurantId, reservationId), { method: 'POST' })
      return mapReservationActionResponse(result.data as AnyRecord)
    },
    completeService: async (restaurantId: string, reservationId: string) => {
      const result = await httpClient<unknown>(endpoints.reservations.completeService(restaurantId, reservationId), { method: 'POST' })
      return mapReservationActionResponse(result.data as AnyRecord)
    },
    getArrivalOptions: async (reservationId: string) =>
      (await httpClient<ReservationArrivalOptions>(endpoints.reservations.arrivalOptions(reservationId))).data,
    offerArrival: async (reservationId: string, arrivalAt: string) =>
      (await httpClient<ReservationArrivalOffer>(endpoints.reservations.arrivalOffer(reservationId), {
        method: 'POST', body: JSON.stringify({ arrivalAt }),
      })).data,
    acceptArrival: async (reservationId: string, consentToken: string) =>
      (await httpClient<ReservationArrivalOffer>(endpoints.reservations.arrivalAccept(reservationId), {
        method: 'POST', body: JSON.stringify({ consentToken }),
      })).data,
    getHistoryForRestaurant: async (restaurantId: string, reservationId: string) => {
      const result = await httpClient<unknown>(endpoints.reservations.restaurantHistory(restaurantId, reservationId))
      const data = result.data && typeof result.data === 'object' ? result.data as AnyRecord : {}
      return mapReservationHistoryResponse(data)
    },
    create: async (restaurantId: string, request: CreateReservationRequest, signal?: AbortSignal) => {
      const result = await httpClient<unknown>(endpoints.reservations.create(restaurantId), {
        method: 'POST',
        signal,
        body: JSON.stringify({
          tableId: Number(request.tableId),
          reservedAt: request.reservedAt,
          peopleCount: request.peopleCount,
          note: request.note?.trim() || null,
          acceptsLimitedSeating: Boolean(request.acceptsLimitedSeating),
          expectedDepositAmount: request.expectedDepositAmount,
        }),
      })

      const data = result.data && typeof result.data === 'object' ? result.data as AnyRecord : {}
      return mapReservationResponse(data)
    },
    cancel: async (reservationId: string, reason?: string | null) => {
      const result = await httpClient<unknown>(endpoints.reservations.customerCancel(reservationId), {
        method: 'POST',
        body: JSON.stringify({ reason: reason?.trim() || null }),
      })

      const data = result.data && typeof result.data === 'object' ? result.data as AnyRecord : {}
      return mapReservationActionResponse(data)
    },
    cancelForRestaurant: async (restaurantId: string, reservationId: string, reason?: string | null) => {
      const result = await httpClient<unknown>(endpoints.reservations.restaurantCancel(restaurantId, reservationId), {
        method: 'POST',
        body: JSON.stringify({ reason: reason?.trim() || null }),
      })

      const data = result.data && typeof result.data === 'object' ? result.data as AnyRecord : {}
      return mapReservationActionResponse(data)
    },
  },

  reservationPayments: {
    capabilities: async () => (await httpClient<PaymentCapabilities>(endpoints.payments.capabilities)).data,
    summary: async (reservationId: string) =>
      (await httpClient<ReservationPaymentSummary>(endpoints.reservations.payment(reservationId))).data,
    authorize: async (restaurantId: string, reservationId: string) =>
      (await httpClient<ReservationPaymentSummary>(endpoints.reservations.authorizePayment(restaurantId, reservationId), {
        method: 'POST',
      })).data,
    checkout: async (reservationId: string, idempotencyKey: string) =>
      (await httpClient<CheckoutPaymentResponse>(endpoints.reservations.paymentCheckout(reservationId), {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
      })).data,
    refresh: async (paymentId: number) =>
      (await httpClient<CheckoutPaymentResponse>(endpoints.payments.refresh(paymentId), {
        method: 'POST',
      })).data,
    testOutcome: async (paymentId: number, outcome: 'Succeeded' | 'Failed' | 'Cancelled' | 'Pending') =>
      (await httpClient<CheckoutPaymentResponse>(endpoints.payments.testOutcome(paymentId), {
        method: 'POST', body: JSON.stringify({ outcome }),
      })).data,
    refundTestOutcome: async (refundId: number, outcome: 'Succeeded' | 'Failed' | 'Pending') =>
      (await httpClient<ReservationRefundResponse>(endpoints.refunds.testOutcome(refundId), {
        method: 'POST', body: JSON.stringify({ outcome }),
      })).data,
    refreshRefund: async (refundId: number) =>
      (await httpClient<ReservationRefundResponse>(endpoints.refunds.refresh(refundId), {
        method: 'POST',
      })).data,
  },
  orders: {
    list: () => orders,
  },
  payments: {
    list: () => payments,
  },
  settlements: {
    list: () => settlements,
  },

  admin: {
    rows: async (key: AdminModuleKey): Promise<AdminRow[]> => {
      if (key === 'restaurants') {
        const restaurantList = await ecafeApi.restaurants.list()
        return restaurantList.map(restaurantRow)
      }

      if (key === 'contracts') {
        return ecafeApi.contracts.listAll()
      }

      if (key === 'tables') {
        const restaurantList = await ecafeApi.restaurants.list()
        const tableGroups = await Promise.all(restaurantList.map((restaurant) => ecafeApi.tables.list(restaurant.id)))
        return tableGroups.flat().map(tableRow)
      }

      if (key === 'staff') {
        const restaurantList = await ecafeApi.restaurants.list()
        const staffGroups = await Promise.all(restaurantList.map((restaurant) => ecafeApi.staff.byRestaurant(restaurant.id)))
        return staffGroups.flat().map(staffRow)
      }

      if (key === 'categories') {
        const restaurantList = await ecafeApi.restaurants.list()
        const categoryGroups = await Promise.all(restaurantList.map((restaurant) => ecafeApi.menu.categories(restaurant.id)))
        return categoryGroups.flat().map(categoryRow)
      }

      if (key === 'menu') {
        const restaurantList = await ecafeApi.restaurants.list()
        const itemGroups = await Promise.all(restaurantList.map((restaurant) => ecafeApi.menu.adminItems(restaurant.id)))
        return itemGroups.flat().map(menuRow)
      }

      if (key === 'restaurant-groups') {
        const groups = await ecafeApi.restaurantGroups.list()
        return groups.map((group) => ({
          id: group.id,
          title: group.name,
          subtitle: group.legalName || '-',
          status: group.isActive ? 'Aktiv' : 'Deaktiv',
          tone: group.isActive ? 'success' : 'neutral',
          meta: group.legalName || '-',
          value: '-',
        }))
      }

      if (key === 'audit-logs') {
        return []
      }

      return getAdminRows(key)
    },
  },

  auditLogs: {
    page: (restaurantId: string, query: AuditLogQuery = {}) =>
      safe(async () => {
        const result = await httpClient<unknown>(`${endpoints.auditLogs.list(restaurantId)}${buildAuditLogQuery(query)}`)
        return asPaginated(result.data, mapAuditLog)
      }, {
        items: [],
        pageIndex: 1,
        totalPages: 1,
        totalCount: 0,
        hasPreviousPage: false,
        hasNextPage: false,
      } as PaginatedResponse<AuditLogEntry>),
    list: async (restaurantId: string, query: AuditLogQuery = {}) => {
      const page = await ecafeApi.auditLogs.page(restaurantId, query)
      return page.items
    },
  },

  outbox: {
    page: (query: OutboxMessageQuery = {}) =>
      safe(async () => {
        const result = await httpClient<unknown>(`${endpoints.outbox.list}${buildOutboxQuery(query)}`)
        return asPaginated(result.data, mapOutboxMessage)
      }, {
        items: [],
        pageIndex: 1,
        totalPages: 1,
        totalCount: 0,
        hasPreviousPage: false,
        hasNextPage: false,
      } as PaginatedResponse<OutboxMessage>),
    detail: async (messageId: string) => {
      const result = await httpClient<unknown>(endpoints.outbox.detail(messageId))
      return mapOutboxMessage(result.data as AnyRecord)
    },
    retry: async (messageId: string) => {
      const result = await httpClient<unknown>(endpoints.outbox.retry(messageId), {
        method: 'POST',
      })
      return mapOutboxMessage(result.data as AnyRecord)
    },
  },
}
