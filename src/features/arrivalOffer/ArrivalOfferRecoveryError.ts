export class ArrivalOfferRecoveryError extends Error {
  readonly key: 'storageUnavailable' | 'busy'
  constructor(key: 'storageUnavailable' | 'busy') { super(key); this.name = 'ArrivalOfferRecoveryError'; this.key = key }
}
