import type { ArrivalOfferRowView } from './ArrivalOfferRowView'

export type ArrivalOfferRowsProps = { rows: ArrivalOfferRowView[]; busy?: boolean; onRemove?: (itemId: number) => void }
