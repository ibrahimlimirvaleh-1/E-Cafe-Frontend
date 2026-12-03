export type MfaUpdateLease = {
  isCurrent: () => boolean
  complete: () => boolean
  dispose: () => void
}
