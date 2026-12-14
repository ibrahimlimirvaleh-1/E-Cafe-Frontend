import type { SelectionSnapshot } from './SelectionSnapshot'
import type { SelectionDraftLine } from './SelectionDraftLine'

export type SelectionSummaryProps = { selection: SelectionSnapshot; draft?: SelectionDraftLine[]; depositAmount: number; customerView?: boolean }
