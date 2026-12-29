import { useLayoutEffect, useRef, useState } from 'react'
import { ApiError } from '../../shared/api/httpClient'
import { lookupFloorPlanOperation, readFloorPlanContext, submitFloorPlanOperation } from './floorPlanManagementApi'
import { encodeFloorPlanPointer, parseFloorPlanPointer } from './floorPlanPointerStorage'
import type { FloorPlanContext } from './FloorPlanContext'
import type { FloorPlanOperation } from './FloorPlanOperation'

export function useFloorPlanWrite(restaurantId: number, audience: 'admin' | 'manager', key: string, current: () => boolean,
  acceptContext: (context: FloorPlanContext, settled?: boolean) => void, refresh: () => void) {
  const storageKey = 'ecafe.floorPlan.v1:' + key
  const [raw, setRaw] = useState(() => {
    try { return sessionStorage.getItem(storageKey) } catch { return null }
  })
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [action, setAction] = useState<'retry' | 'discard' | null>(null)
  const binary = useRef<Extract<FloorPlanOperation, { kind: 'image' }> | null>(null)
  const request = useRef<AbortController | null>(null)
  const pending = parseFloorPlanPointer(raw, audience)

  useLayoutEffect(() => () => request.current?.abort(), [])

  async function run(mode: 'start' | 'lookup' | 'retry' | 'discard', initial?: FloorPlanOperation) {
    if (request.current || !current() || (mode === 'start' ? raw !== null || !initial : !pending) ||
      ((mode === 'retry' || mode === 'discard') && action !== mode)) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setStatus('')
    setAction(null)
    let owner = raw
    let submittingNew = false
    const live = () => current() && !controller.signal.aborted
    const owns = () => {
      if (!live()) return false
      const stored = sessionStorage.getItem(storageKey)
      if (stored === owner) return true
      setRaw(stored)
      binary.current = null
      setStatus('unknownResult')
      return false
    }
    const finish = (nextStatus: string, context?: FloorPlanContext) => {
      if (!owns()) return
      sessionStorage.removeItem(storageKey)
      binary.current = null
      setRaw(null)
      if (context) acceptContext(context, true)
      setStatus(nextStatus)
    }
    const store = (next: string) => {
      sessionStorage.setItem(storageKey, next)
      owner = next
      setRaw(next)
    }
    try {
      if (!owns()) return
      let appliedVersion: number
      if (mode === 'start' && initial) {
        store(encodeFloorPlanPointer(initial))
        binary.current = initial.kind === 'image' ? initial : null
        submittingNew = true
        appliedVersion = await submitFloorPlanOperation(restaurantId, audience, initial, controller.signal)
        submittingNew = false
      } else if (pending) {
        try {
          appliedVersion = await lookupFloorPlanOperation(restaurantId, audience, pending.requestId, pending.expectedVersion, controller.signal)
        } catch (error) {
          if (pending.appliedVersion !== undefined || !(error instanceof ApiError && error.statusCode === 404 && error.code === 'FloorPlanRequestNotFound')) throw error
          if (!owns()) return
          const context = await readFloorPlanContext(restaurantId, audience, controller.signal)
          if (!owns()) return
          if (context.version !== pending.expectedVersion) {
            acceptContext(context)
            setStatus('changedPending')
            return
          }
          const original = pending.intent ?? (binary.current?.requestId === pending.requestId && binary.current.expectedVersion === pending.expectedVersion ? binary.current : null)
          const canRetry = audience === 'admin' || context.canManage
          const canDiscard = !original || (pending.rejectedPoints === true && context.canManage)
          if (mode === 'discard' && canDiscard) {
            finish('discarded', context)
            return
          }
          if (mode !== 'retry' || !original || !canRetry || pending.rejectedPoints) {
            acceptContext(context)
            setStatus(pending.rejectedPoints ? 'rejectedPoints' : 'notFound')
            setAction(canDiscard ? 'discard' : original && canRetry && !pending.rejectedPoints ? 'retry' : null)
            return
          }
          try {
            appliedVersion = await submitFloorPlanOperation(restaurantId, audience, original, controller.signal)
          } catch (replayError) {
            if (audience !== 'manager' || original.kind !== 'points' || !(replayError instanceof ApiError) ||
              replayError.statusCode !== 400 || replayError.code !== 'FloorPlanInvalid') throw replayError
            if (!owns()) return
            store(JSON.stringify({ ...pending, rejectedPoints: true }))
            setStatus('rejectedPoints')
            setAction('discard')
            return
          }
        }
      } else return
      if (!owns()) return
      // Remember a seen receipt so a later contradictory 404 cannot authorize a replay.
      const pointer = parseFloorPlanPointer(owner, audience)
      if (!pointer || (pointer.appliedVersion !== undefined && pointer.appliedVersion > appliedVersion)) throw Error('Stale floor plan receipt')
      if (pointer.appliedVersion !== appliedVersion) {
        store(JSON.stringify({ ...pointer, appliedVersion }))
      }
      const context = await readFloorPlanContext(restaurantId, audience, controller.signal)
      if (!owns()) return
      if (context.version < appliedVersion) throw Error('Stale floor plan context')
      finish('saved', context)
    } catch (error) {
      if (!live()) return
      try {
        if (!owns()) return
        if (submittingNew && error instanceof ApiError && [400, 401, 403, 404, 409, 413, 415, 422, 429].includes(error.statusCode)) {
          finish(error.statusCode === 409 ? 'changed' : 'failure')
          if ([401, 403, 404, 409].includes(error.statusCode)) refresh()
        } else {
          setStatus(owner === null ? 'failure' : 'unknownResult')
        }
      } catch {
        setStatus(owner === null ? 'failure' : 'unknownResult')
      }
    } finally {
      if (live()) setBusy(false)
      if (request.current === controller) request.current = null
    }
  }

  return { run, busy, pending, status, action, blocked: raw !== null }
}
