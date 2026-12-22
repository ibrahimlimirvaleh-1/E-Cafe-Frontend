import type { RefObject } from 'react'
import type { CatalogFilterState } from './CatalogFilterState'
import type { CatalogGroup } from './CatalogGroup'

export type CatalogFilterControlsProps = {
  draft: CatalogFilterState
  update: (next: CatalogFilterState) => void
  groups: CatalogGroup[] | undefined
  groupsLoading: boolean
  groupsError: boolean
  retryGroups: () => void
  invalidMaximum: boolean
  maximumInput: RefObject<HTMLInputElement | null>
  clearInvalid: () => void
  pending: boolean
  clear: () => void
}
