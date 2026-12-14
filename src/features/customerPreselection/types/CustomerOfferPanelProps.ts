import type { useArrivalOfferController } from '../../arrivalOffer/useArrivalOfferController'
import type { ArrivalOfferScope } from '../../arrivalOffer/types/ArrivalOfferScope'
export type CustomerOfferPanelProps = { state: ReturnType<typeof useArrivalOfferController>; scope: ArrivalOfferScope; depositAmount: number; timeZone?: string | null; readOnly?: boolean; awaitingConversion?: boolean; onRefresh?: () => void }
