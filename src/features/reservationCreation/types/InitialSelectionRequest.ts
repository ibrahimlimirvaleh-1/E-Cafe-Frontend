import type { SelectionDraftLine } from '../../reservationSelection/types/SelectionDraftLine'
export type InitialSelectionRequest = { tableId: number; reservedAt: string; peopleCount: number; note: string | null; acceptsLimitedSeating: boolean; expectedDepositAmount: number; preselectionRequestId: string; preselectionItems: SelectionDraftLine[] }
