import { RequestTimeoutError } from './RequestTimeoutError'

export async function withRequestDeadline<T>(caller: AbortSignal | null | undefined, duration: number, operation: (signal: AbortSignal) => Promise<T>): Promise<T> {
  caller?.throwIfAborted()
  const controller = new AbortController()
  let rejectWait: (reason: unknown) => void = () => {}
  const canceled = new Promise<never>((_, reject) => { rejectWait = reject })
  const cancel = (reason: unknown) => { rejectWait(reason); controller.abort(reason) }
  const onAbort = () => cancel(caller!.reason)
  caller?.addEventListener('abort', onAbort, { once: true })
  const timer = setTimeout(() => cancel(new RequestTimeoutError()), duration)
  try { return await Promise.race([operation(controller.signal), canceled]) }
  finally { clearTimeout(timer); caller?.removeEventListener('abort', onAbort) }
}

// A waiter can leave the shared refresh without canceling its cookie transport.
export function waitForRequest<T>(promise: Promise<T>, signal?: AbortSignal | null): Promise<T> {
  if (!signal) return promise
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const canceled = () => reject(signal.reason)
    signal.addEventListener('abort', canceled, { once: true })
    promise.then(value => { signal.removeEventListener('abort', canceled); if (!signal.aborted) resolve(value) }, error => { signal.removeEventListener('abort', canceled); if (!signal.aborted) reject(error) })
  })
}
