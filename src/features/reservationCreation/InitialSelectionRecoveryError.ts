export class InitialSelectionRecoveryError extends Error {
  readonly key: 'storageUnavailable' | 'busy'
  constructor(key: 'storageUnavailable' | 'busy') { super(key); this.key = key }
}
