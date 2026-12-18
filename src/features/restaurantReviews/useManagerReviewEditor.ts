import { useEffect, useRef, useState } from 'react'
import { readManagerProfileReviews } from './readManagerProfileReviews'
import { useReviewOperation } from './useReviewOperation'
import type { ManagerProfileReview } from './types/ManagerProfileReview'
import type { ManagerProfileReviewPage } from './types/ManagerProfileReviewPage'
import type { ReviewScope } from './types/ReviewScope'

export function useManagerReviewEditor(scope: ReviewScope, reload: (signal?: AbortSignal) => Promise<ManagerProfileReviewPage>, initialReviewId: number) {
  const [targetId, setTargetId] = useState(initialReviewId), target = useRef(initialReviewId)
  const [row, setRow] = useState<ManagerProfileReview | null>(null), [reading, setReading] = useState(false), [readError, setReadError] = useState(false), [missing, setMissing] = useState(false)
  const [action, setAction] = useState<'reply' | 'deleteReply' | 'report' | null>(null), [draft, setDraft] = useState(''), [version, setVersion] = useState(0), [latest, setLatest] = useState(false), [reportOpen, setReportOpen] = useState(false)
  const active = useRef(false), request = useRef<AbortController | null>(null), lastHandled = useRef<string | null>(null), retained = useRef<{ id: number; action: string } | null>(null)
  const submitting = useRef(false), readEpoch = useRef(0)
  const reloadRef = useRef(reload); reloadRef.current = reload
  const current = (signal: AbortSignal) => active.current && !signal.aborted && scope.current()
  async function inspect(id: number, parentSignal?: AbortSignal) {
    const epoch = ++readEpoch.current
    request.current?.abort()
    const controller = new AbortController(); request.current = controller
    const abort = () => controller.abort(parentSignal?.reason)
    if (parentSignal?.aborted) abort(); else parentSignal?.addEventListener('abort', abort, { once: true })
    setReading(true); setReadError(false)
    try {
      const page = await readManagerProfileReviews(scope.restaurantId, controller.signal, id === 2147483647 ? undefined : id + 1)
      if (!current(controller.signal) || readEpoch.current !== epoch || request.current !== controller || target.current !== id) return null
      const found = page.items.find(item => item.review.id === id) ?? null
      setRow(found); setMissing(!found); setReadError(page.managementError)
      if (!found?.manager) setReportOpen(false)
      if (!found) { setReportOpen(false); void reloadRef.current().catch(() => {}) }
      return found
    } catch (caught) {
      if (current(controller.signal) && readEpoch.current === epoch && request.current === controller) { setReadError(true); setReportOpen(false) }
      throw caught
    } finally {
      parentSignal?.removeEventListener('abort', abort)
      if (request.current === controller) { request.current = null; if (active.current && !controller.signal.aborted) setReading(false) }
    }
  }
  async function refresh(signal?: AbortSignal) {
    const epoch = ++readEpoch.current
    // Yeni oxuma tamamlanana qeder kohne icaze yazini acmir ve kohne inspect neticesi geri qayitmir.
    request.current?.abort(); request.current = null; setReading(true)
    try {
      const page = await reloadRef.current(signal)
      if (signal?.aborted || !active.current || !scope.current() || readEpoch.current !== epoch) return
      if (target.current) {
        const found = page.items.find(item => item.review.id === target.current)
        if (found) { setRow(found); setMissing(false); setReadError(page.managementError); if (!found.manager) setReportOpen(false) }
        else await inspect(target.current, signal)
      }
    } catch (caught) {
      if (!signal?.aborted && active.current && scope.current() && readEpoch.current === epoch) { setReadError(true); setReportOpen(false) }
      throw caught
    } finally { if (active.current && readEpoch.current === epoch) setReading(false) }
  }
  const operation = useReviewOperation(scope, signal => refresh(signal))
  const [statusTarget, setStatusTarget] = useState(operation.pending?.targetId ?? 0)
  useEffect(() => { if (!operation.busy) submitting.current = false }, [operation.phase])
  useEffect(() => {
    active.current = true
    const pending = operation.pending
    const id = pending?.targetId ?? initialReviewId
    if (id) {
      target.current = id; setTargetId(id)
      if (pending && ['reply', 'deleteReply', 'report'].includes(pending.kind)) {
        setAction(pending.kind as 'reply' | 'deleteReply' | 'report'); setDraft(pending.kind === 'report' ? pending.reason || '' : pending.body || ''); setVersion(pending.expectedVersion ?? 0)
        retained.current = { id, action: pending.kind }
      }
      void inspect(id).catch(() => {})
    }
    return () => { active.current = false; request.current?.abort() }
  }, [])
  useEffect(() => {
    const last = operation.last
    if (last && lastHandled.current !== last.receipt.requestId) { lastHandled.current = last.receipt.requestId; setAction(null); setDraft(''); retained.current = null; setReportOpen(false); setLatest(false) }
  }, [operation.last])
  function begin(next: 'reply' | 'deleteReply' | 'report', item: ManagerProfileReview) {
    if (!scope.current() || submitting.current || operation.busy || operation.locked || !item.manager || next !== 'report' && !item.manager.canReply) return
    const id = item.review.id
    target.current = id; setTargetId(id); setRow(item); setMissing(false); setAction(next); setReportOpen(next === 'report'); setLatest(false)
    setStatusTarget(0)
    if (retained.current?.id !== id || retained.current.action !== next) { setDraft(next === 'reply' ? item.manager.review.reply?.body || '' : ''); setVersion(item.manager.replyVersion) }
    retained.current = { id, action: next }
    void inspect(id).catch(() => {})
  }
  const available = Boolean(row?.manager && !reading && !readError && !missing)
  const canWrite = available && (!action || action === 'report' || row!.manager!.canReply)
  function submit() {
    if (!canWrite || !action || !row || request.current || target.current !== targetId || row.review.id !== targetId || retained.current?.action !== action || !scope.current() || submitting.current || operation.busy || operation.locked || action !== 'deleteReply' && !draft.trim()) return
    submitting.current = true
    setStatusTarget(targetId)
    operation.start({ kind: action, restaurantId: scope.restaurantId, targetId, ...(action === 'report' ? { reason: draft } : { expectedVersion: version, ...(action === 'reply' ? { body: draft } : {}) }) })
  }
  return { targetId, statusTarget, row, reading, readError, missing, action, draft, setDraft, reportOpen, setReportOpen: (open: boolean) => { if (!submitting.current && !operation.busy) setReportOpen(open) }, latest, operation, available, canWrite,
    begin, submit, refresh,
    cancel: () => { if (!submitting.current && !operation.busy && !operation.locked) { setAction(null); setReportOpen(false) } },
    resumeReport: () => { if (available && !operation.busy && action === 'report') setReportOpen(true) },
    viewLatest: async () => { await inspect(target.current); if (active.current && scope.current()) setLatest(true) },
    acceptLatest: () => { if (available && row?.manager) { setVersion(row.manager.replyVersion); operation.acceptLatest(); setLatest(false); if (!row.manager.canReply && action !== 'report') setAction(null) } },
    acknowledgeMissing: () => { operation.acceptLatest(); setAction(null); setLatest(false) },
  }
}
