import type { ArrivalOfferLine } from '../../arrivalOffer/types/ArrivalOfferLine'
export type CustomerOfferRowsProps = { items: ArrivalOfferLine[]; busy?: boolean; removalId?: number | null; onRemove?: (itemId: number) => void; onConfirmRemove?: () => void; onCancelRemove?: () => void }
