import { ApiError } from '../../shared/api/httpClient'

const names = ['ProductOfferRequestInvalid', 'ProductOfferArrivalRequired', 'ProductOfferUnavailable', 'ProductOfferChanged', 'ProductOfferRequestConflict', 'ProductOfferRequestNotFound', 'ProductOfferEmpty', 'ProductOfferAlreadyConsented']
export const arrivalOfferErrorCode = (error: unknown) => error instanceof ApiError ? names[Number(error.code) - 5147] || String(error.code || '') : ''
export function arrivalOfferRejectionKey(error: unknown) {
  return ({ ProductOfferRequestInvalid: 'invalidResponse', ProductOfferArrivalRequired: 'notArrived', ProductOfferUnavailable: 'inactive', ProductOfferChanged: 'staleHint', ProductOfferRequestConflict: 'invalidResponse', ProductOfferEmpty: 'emptyHint' } as Record<string, string>)[arrivalOfferErrorCode(error)] || 'staleHint'
}
