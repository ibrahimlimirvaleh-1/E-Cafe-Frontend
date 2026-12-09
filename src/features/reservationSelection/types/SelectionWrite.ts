import type { SelectionDraftLine } from './SelectionDraftLine'

export type SelectionWrite = { requestId: string; expectedRevision: number; items: SelectionDraftLine[] }
