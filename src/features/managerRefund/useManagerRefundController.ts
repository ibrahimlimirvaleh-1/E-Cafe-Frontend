import type { ManagerRefundControllerInput } from './types/ManagerRefundControllerInput'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { managerRefundApi } from './managerRefundApi'
import type {
  CreateManagerRefund,
  ManagerRefundOperation,
  ManagerRefundQuote,
} from './managerRefundContracts'
import {
  clearManagerRefundIntent,
  managerRefundPointerKey,
  readManagerRefundIntent,
  readManagerRefundPointer,
  storeManagerRefundIntent,
  withManagerRefundLock,
  type ManagerRefundPointer,
  type ManagerRefundScope,
} from './managerRefundIntent'
import {
  managerRefundCanCheck,
  managerRefundDraftValid,
  managerRefundSelection,
  type ManagerRefundDraft,
  type ManagerRefundStatus,
} from './managerRefundView'
import {
  canCreateManagerRefund,
  managerRefundFinancialSummary,
  managerRefundOperationMatches,
  managerRefundQuoteIsCurrent,
  managerRefundResult,
  managerRefundReview,
} from './managerRefundModel'
import {
  managerRefundErrorMessage,
  isManagerRefundAccessError,
  managerRefundErrorKeys,
} from './managerRefundMessages'
import type { ManagerRefundFlowProps } from './ManagerRefundFlow'
import { ApiError } from '../../shared/api/httpClient'
import { useAuth } from '../../shared/auth/AuthContext'
import { decodeJwtPayload } from '../../shared/auth/jwt'
import { getAccessToken } from '../../shared/auth/tokenStorage'
import { i18n } from '../../shared/i18n/i18n'

const t = (key: string) => i18n.t('ui.managerRefund.' + key)
const terminal = (operation: ManagerRefundOperation) => !managerRefundCanCheck(operation.status)

export function useManagerRefundController({
  context,
  payment,
  refundId,
  onBusy,
  revalidate,
}: ManagerRefundControllerInput) {
  const auth = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const claims = decodeJwtPayload(getAccessToken() || '')
  const scope: ManagerRefundScope = {
    userId: auth.user!.userId,
    sessionId: typeof claims?.sessionId === 'string' ? claims.sessionId : '',
    restaurantId: context.restaurantId,
    orderId: context.orderId,
  }
  const scopeKey = `${auth.scopeRevision}:${scope.userId}:${auth.user!.roleId}:${context.restaurantId}:${context.orderId}:${payment.id}`
  const scopeKeyRef = useRef(scopeKey)
  scopeKeyRef.current = scopeKey
  const mounted = useRef(false)
  const inFlight = useRef<symbol | null>(null)
  const requestControllers = useRef(new Set<AbortController>())
  const [stage, setStage] = useState<'select' | 'review' | 'result'>('select')
  const [booting, setBooting] = useState(true)
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState<ManagerRefundDraft>({ quantities: {}, reason: '', note: '' })
  const [quote, setQuote] = useState<ManagerRefundQuote | null>(null)
  const [consent, setConsent] = useState(false)
  const [operation, setOperation] = useState<ManagerRefundOperation | null>(null)
  const [pointer, setPointer] = useState<ManagerRefundPointer | null>(null)
  const [intent, setIntent] = useState<CreateManagerRefund | null>(null)
  const [canRetry, setCanRetry] = useState(false)
  const [error, setError] = useState('')
  const [fatal, setFatal] = useState(false)
  const latestOperationRef = useRef(operation)
  latestOperationRef.current = operation
  const isCurrentSession = () =>
    Boolean(scope.sessionId) &&
    mounted.current &&
    scopeKeyRef.current === scopeKey &&
    auth.isCurrentSession(scope.userId, auth.scopeRevision.split(':')[0], '3', String(scope.restaurantId))
  const lines = payment.lines.map(line => ({
    orderItemId: line.orderItemId,
    name: line.name,
    paidQuantity: line.paidQuantity,
    refundedQuantity: line.refundedQuantity,
    availableQuantity: line.refundableQuantity,
    paidUnitAmount: line.paidUnitAmount,
  }))
  const limits = {
    reasonMin: context.capability.reasonMinLength,
    reasonMax: context.capability.reasonMaxLength,
    noteMin: context.capability.managerNoteMinLength,
    noteMax: context.capability.managerNoteMaxLength,
  }
  const goBack = () => navigate('/admin/orders/' + scope.orderId + '?restaurantId=' + scope.restaurantId)
  useEffect(() => {
    onBusy(busy)
    return () => onBusy(false)
  }, [busy, onBusy])
  async function runOperation(work: (signal: AbortSignal) => Promise<void>) {
    if (inFlight.current || !isCurrentSession()) return
    const token = Symbol()
    const controller = new AbortController()
    inFlight.current = token
    requestControllers.current.add(controller)
    setBusy(true)
    setError('')
    try {
      await work(controller.signal)
    } catch (caught) {
      if (!controller.signal.aborted && isCurrentSession()) {
        setError(managerRefundErrorMessage(caught))
        if (isManagerRefundAccessError(caught) || booting) setFatal(true)
      }
    } finally {
      requestControllers.current.delete(controller)
      if (inFlight.current === token) {
        inFlight.current = null
        if (isCurrentSession()) {
          setBusy(false)
          setBooting(false)
        }
      }
    }
  }
  function validateOperation(value: ManagerRefundOperation, body?: CreateManagerRefund) {
    if (!managerRefundOperationMatches(value, payment, context.tableSessionId, scope.userId, body)) {
      throw new Error(t('invalidResponse'))
    }
  }
  function acceptOperation(value: ManagerRefundOperation, body?: CreateManagerRefund) {
    validateOperation(value, body)
    if (!isCurrentSession()) return
    setOperation(value)
    setPointer(null)
    setIntent(null)
    setCanRetry(false)
    setQuote(null)
    setConsent(false)
    setStage('result')
    if (terminal(value)) {
      try {
        clearManagerRefundIntent(scope, payment.id, value.requestId)
      } catch {
        setError(t('storageUnavailable'))
      }
    }
    revalidate()
  }
  function showUnknownRequest(value: ManagerRefundPointer) {
    if (!isCurrentSession()) return
    const stored = readManagerRefundIntent(scope, payment.id)
    setIntent(stored?.requestId === value.requestId ? stored : null)
    setPointer(value)
    setOperation(null)
    setQuote(null)
    setConsent(false)
    setCanRetry(false)
    setStage('result')
  }
  async function recoverRequest(value: ManagerRefundPointer, signal: AbortSignal) {
    showUnknownRequest(value)
    try {
      const found = await managerRefundApi.byRequest(
        scope.restaurantId,
        scope.orderId,
        value.requestId,
        signal,
      )
      if (isCurrentSession()) acceptOperation(found, readManagerRefundIntent(scope, payment.id) || undefined)
    } catch (caught) {
      if (!isCurrentSession()) return
      if (caught instanceof ApiError && caught.statusCode === 404) {
        setCanRetry(readManagerRefundIntent(scope, payment.id)?.requestId === value.requestId)
        return
      }
      throw caught
    }
  }
  useEffect(() => {
    mounted.current = true
    inFlight.current = null
    void runOperation(async signal => {
      if (refundId) {
        try {
          const found = await managerRefundApi.get(scope.restaurantId, scope.orderId, refundId, signal)
          if (!signal.aborted && isCurrentSession()) acceptOperation(found)
        } catch (caught) {
          if (!signal.aborted && isCurrentSession()) {
            setFatal(true)
            throw caught
          }
        }
        return
      }
      const stored = readManagerRefundPointer(scope, payment.id)
      const body = readManagerRefundIntent(scope, payment.id)
      if (stored || body) {
        await recoverRequest(
          stored || {
            version: 1,
            requestId: body!.requestId,
            sourcePaymentId: payment.id,
            expectedAmount: body!.expectedAmount,
          },
          signal,
        )
        return
      }
      const pending = context.refunds.find(
        item => item.sourcePaymentId === payment.id && managerRefundCanCheck(item.status),
      )
      if (pending) acceptOperation(pending)
    })
    return () => {
      mounted.current = false
      inFlight.current = null
      for (const controller of requestControllers.current) controller.abort()
    }
  }, [])
  useEffect(() => {
    const changed = (event: StorageEvent) => {
      if (event.key !== managerRefundPointerKey(scope, payment.id) || inFlight.current || !isCurrentSession())
        return
      void runOperation(async signal => {
        const pending = readManagerRefundPointer(scope, payment.id)
        if (pending) await recoverRequest(pending, signal)
        else if (latestOperationRef.current && managerRefundCanCheck(latestOperationRef.current.status)) {
          const found = await managerRefundApi.get(
            scope.restaurantId,
            scope.orderId,
            latestOperationRef.current.id,
            signal,
          )
          if (isCurrentSession()) acceptOperation(found)
        }
      })
    }
    window.addEventListener('storage', changed)
    return () => window.removeEventListener('storage', changed)
  }, [scopeKey])
  async function review() {
    const selected = managerRefundSelection(lines, draft)
    if (
      !selected ||
      !managerRefundDraftValid(lines, draft, limits) ||
      !canCreateManagerRefund(context, payment)
    )
      return
    await runOperation(async signal => {
      const result = await managerRefundApi.quote(
        scope.restaurantId,
        scope.orderId,
        payment.id,
        selected,
        signal,
      )
      if (!isCurrentSession()) return
      if (
        result.currencyCode !== payment.currencyCode ||
        result.isTest !== payment.isTest ||
        result.amount <= 0 ||
        result.amount > payment.availableAmount
      )
        throw new Error(t('invalidResponse'))
      setQuote(result)
      setConsent(false)
      setStage('review')
    })
  }
  function updateOperationRoute(value: ManagerRefundOperation) {
    if (!isCurrentSession()) return
    const query = new URLSearchParams(params)
    query.set('sourcePaymentId', String(payment.id))
    query.set('refundId', String(value.id))
    setParams(query, { replace: true })
  }
  async function sendRefund(body: CreateManagerRefund, signal: AbortSignal) {
    const recovery = {
      version: 1 as const,
      requestId: body.requestId,
      sourcePaymentId: payment.id,
      expectedAmount: body.expectedAmount,
    }
    storeManagerRefundIntent(scope, body)
    showUnknownRequest(recovery)
    try {
      const result = await managerRefundApi.create(scope.restaurantId, scope.orderId, body, signal)
      if (!isCurrentSession()) return
      acceptOperation(result, body)
      updateOperationRoute(result)
    } catch (caught) {
      if (!isCurrentSession()) return
      if (isManagerRefundAccessError(caught)) throw caught
      try {
        const found = await managerRefundApi.byRequest(
          scope.restaurantId,
          scope.orderId,
          body.requestId,
          signal,
        )
        if (isCurrentSession()) {
          acceptOperation(found, body)
          updateOperationRoute(found)
        }
      } catch (lookup) {
        if (!isCurrentSession()) return
        if (isManagerRefundAccessError(lookup)) throw lookup
        if (
          lookup instanceof ApiError &&
          lookup.statusCode === 404 &&
          caught instanceof ApiError &&
          managerRefundErrorKeys[String(caught.code)]
        ) {
          clearManagerRefundIntent(scope, payment.id, body.requestId)
          setPointer(null)
          setIntent(null)
          setStage('select')
          setQuote(null)
          setConsent(false)
          setError(managerRefundErrorMessage(caught))
          revalidate()
        } else {
          setError(t('uncertain'))
          setCanRetry(lookup instanceof ApiError && lookup.statusCode === 404)
        }
      }
    }
  }
  async function submit() {
    if (!quote || !consent || stage !== 'review') return
    await runOperation(signal =>
      withManagerRefundLock(scope, payment.id, async () => {
        if (!isCurrentSession()) return
        const pending = readManagerRefundPointer(scope, payment.id)
        if (pending) {
          await recoverRequest(pending, signal)
          return
        }
        const fresh = await managerRefundApi.context(scope.restaurantId, scope.orderId, signal)
        if (!isCurrentSession()) return
        const selected = managerRefundSelection(lines, draft)
        if (!selected || !managerRefundQuoteIsCurrent(fresh, payment, quote, selected)) {
          setError(t('quoteChanged'))
          setQuote(null)
          setConsent(false)
          setStage('select')
          revalidate()
          return
        }
        await sendRefund(
          {
            requestId: crypto.randomUUID(),
            sourcePaymentId: payment.id,
            items: selected,
            reason: draft.reason.trim(),
            managerNote: draft.note.trim(),
            expectedAmount: quote.amount,
            quoteFingerprint: quote.quoteFingerprint,
          },
          signal,
        )
      }),
    )
  }
  async function retrySavedRequest() {
    if (!intent || !pointer || !canRetry || intent.requestId !== pointer.requestId) return
    await runOperation(signal =>
      withManagerRefundLock(scope, payment.id, async () => {
        if (!isCurrentSession()) return
        const existing = readManagerRefundPointer(scope, payment.id)
        if (existing && existing.requestId !== intent.requestId) {
          await recoverRequest(existing, signal)
          return
        }
        try {
          const found = await managerRefundApi.byRequest(
            scope.restaurantId,
            scope.orderId,
            intent.requestId,
            signal,
          )
          if (isCurrentSession()) {
            acceptOperation(found, intent)
            updateOperationRoute(found)
          }
        } catch (caught) {
          if (isCurrentSession() && caught instanceof ApiError && caught.statusCode === 404)
            await sendRefund(intent, signal)
          else throw caught
        }
      }),
    )
  }
  async function reconcileOperation(status?: ManagerRefundStatus) {
    await runOperation(signal =>
      withManagerRefundLock(scope, payment.id, async () => {
        if (!isCurrentSession()) return
        if (operation) {
          const result = status
            ? await managerRefundApi.simulate(scope.restaurantId, scope.orderId, operation.id, status, signal)
            : operation.canRefresh
              ? await managerRefundApi.refresh(scope.restaurantId, scope.orderId, operation.id, signal)
              : await managerRefundApi.get(scope.restaurantId, scope.orderId, operation.id, signal)
          if (isCurrentSession()) acceptOperation(result)
        } else if (pointer) await recoverRequest(pointer, signal)
      }),
    )
  }
  const summary = managerRefundFinancialSummary(payment)
  const managerName = [auth.user?.name, auth.user?.surname].filter(Boolean).join(' ') || '#' + scope.userId
  const flow: ManagerRefundFlowProps = {
    orderId: scope.orderId,
    timeZone: 'UTC',
    stage,
    summary,
    lines,
    limits,
    draft,
    review: managerRefundReview(quote, draft, summary, managerName),
    result: managerRefundResult(payment, scope.userId, operation, pointer, intent),
    consent,
    busy,
    error,
    canCheck: Boolean(pointer || (operation && managerRefundCanCheck(operation.status))),
    canRetry: canRetry && Boolean(intent),
    onDraft: value => {
      setDraft(value)
      setQuote(null)
      setConsent(false)
    },
    onConsent: setConsent,
    onBack: goBack,
    onEdit: () => {
      if (!busy) {
        setStage('select')
        setQuote(null)
        setConsent(false)
      }
    },
    onReview: () => void review(),
    onSubmit: () => void submit(),
    onCheck: () => void reconcileOperation(),
    onRetry: () => void retrySavedRequest(),
    onSimulate:
      operation &&
      operation.isTest &&
      context.capability.supportsSimulation &&
      context.capability.mode === 'Simulation'
        ? status => {
            if (managerRefundCanCheck(operation.status)) void reconcileOperation(status)
          }
        : undefined,
  }
  return {
    sessionId: scope.sessionId,
    booting,
    fatal,
    error,
    flow,
    blocked: stage === 'select' && !canCreateManagerRefund(context, payment),
    blockedCode: payment.blockedCode || context.capability.blockedCode,
    backPath: '/admin/orders/' + scope.orderId + '?restaurantId=' + scope.restaurantId,
  }
}

export type { ManagerRefundControllerInput } from './types/ManagerRefundControllerInput'
