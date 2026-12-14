import type { SelectionDraftLine } from '../../reservationSelection/types/SelectionDraftLine'
import type { SelectionMenuItem } from './SelectionMenuItem'
export type SelectionProductPickerProps = { items: SelectionMenuItem[]; draft: SelectionDraftLine[]; disabled: boolean; readOnly?: boolean; maxNoteLength: number; onChange: (draft: SelectionDraftLine[]) => void }
