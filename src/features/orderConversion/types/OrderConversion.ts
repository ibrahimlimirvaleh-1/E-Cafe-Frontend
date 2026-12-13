import type { ArrivalConsent } from '../../arrivalOffer/types/ArrivalConsent'
import type { ConversionOrder } from './ConversionOrder'
export type OrderConversion = { id: number; reservationId: number; requestId: string; createdAt: string; actorUserId: number; tableSessionId: number; accepted: ArrivalConsent; order: ConversionOrder }
