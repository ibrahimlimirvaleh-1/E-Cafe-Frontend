import type { ArrivalConsent } from '../../arrivalOffer/types/ArrivalConsent'
import type { OrderConversion } from './OrderConversion'
export type ConversionContext = { reservationId: number; restaurantId: number; tableSessionId: number | null; canConvert: boolean; unavailableReasonCode: string | null; candidateConsent: ArrivalConsent | null; conversion: OrderConversion | null; canSendToKitchen: boolean }
