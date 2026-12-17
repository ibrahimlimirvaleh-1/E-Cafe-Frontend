export const refreshRequestTimeoutMs = 15_000
export function requestTimeoutMs(init?: RequestInit & { timeoutMs?: number }) {
  if (Number.isInteger(init?.timeoutMs) && init!.timeoutMs! > 0 && init!.timeoutMs! <= 300_000) return init!.timeoutMs!
  if (init?.body instanceof FormData) return 120_000
  return ['GET', 'HEAD', 'OPTIONS'].includes((init?.method || 'GET').toUpperCase()) ? 30_000 : 60_000
}
