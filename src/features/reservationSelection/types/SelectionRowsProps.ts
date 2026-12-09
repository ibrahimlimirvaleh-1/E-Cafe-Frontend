import type { SelectionLine } from './SelectionLine'
import type { SelectionDraftLine } from './SelectionDraftLine'

export type SelectionRowsProps = { lines: SelectionLine[]; draft?: SelectionDraftLine[]; editing?: boolean; reduceOnly?: boolean; busy?: boolean; maxNoteLength?: number; onChange?: (items: SelectionDraftLine[]) => void }
