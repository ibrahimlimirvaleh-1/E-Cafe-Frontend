import type { SelectionSnapshot } from './SelectionSnapshot'

export type SelectionReceipt = { requestId: string; appliedRevision: number; selection: SelectionSnapshot }
