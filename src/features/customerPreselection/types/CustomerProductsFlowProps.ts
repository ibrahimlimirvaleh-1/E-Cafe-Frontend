import type { ArrivalOfferScope } from '../../arrivalOffer/types/ArrivalOfferScope'
import type { CustomerReservationProductsProps } from './CustomerReservationProductsProps'

export type CustomerProductsFlowProps = CustomerReservationProductsProps & { scope: ArrivalOfferScope }
