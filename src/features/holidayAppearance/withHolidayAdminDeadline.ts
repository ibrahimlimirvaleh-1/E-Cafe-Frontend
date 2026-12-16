import { holidayAdminRequestTimeoutMs } from './holidayRequestPolicy'

// Timeout cancels only this transport. The caller's lifetime signal stays valid for unknown/read-failed UI and cleanup.
export async function withHolidayAdminDeadline<T>(signal: AbortSignal, operation: (requestSignal: AbortSignal) => Promise<T>): Promise<T> {
  signal.throwIfAborted()
  const controller = new AbortController()
  let rejectWait: (reason: unknown) => void = () => {}
  const canceled = new Promise<never>((_, reject) => { rejectWait = reject })
  const cancel = (reason: unknown) => { rejectWait(reason); controller.abort(reason) }
  const onAbort = () => cancel(signal.reason)
  signal.addEventListener('abort', onAbort, { once: true })
  const timeout = setTimeout(() => cancel(new DOMException('Holiday admin request timed out', 'TimeoutError')), holidayAdminRequestTimeoutMs)
  try {
    // The race also bounds transports that fail to settle promptly after abort; their late result has no UI authority.
    return await Promise.race([operation(controller.signal), canceled])
  } finally {
    clearTimeout(timeout)
    signal.removeEventListener('abort', onAbort)
  }
}
