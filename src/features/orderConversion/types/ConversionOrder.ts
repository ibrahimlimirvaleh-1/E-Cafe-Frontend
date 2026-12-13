import type { SessionOrderResponse } from '../../../shared/api/ecafeApi'
export type ConversionOrder = Pick<SessionOrderResponse, 'id' | 'restaurantId' | 'tableId' | 'tableSessionId' | 'reservationId' | 'waiterUserId' | 'sourceId' | 'statusId' | 'openedAt' | 'sentToKitchenAt' | 'cancelledAt' | 'subtotal' | 'items'>
