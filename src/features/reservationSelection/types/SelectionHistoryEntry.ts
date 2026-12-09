import type { SelectionHistoryLine } from './SelectionHistoryLine'

export type SelectionHistoryEntry = { revision: number; requestId: string; changedAt: string; items: SelectionHistoryLine[] }
