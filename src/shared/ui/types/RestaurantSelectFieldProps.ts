import type { Restaurant } from '../../../entities/types'
import type { PaginationMetadata } from './PaginationMetadata'

export type RestaurantSelectFieldProps = {
  remote?: {
    search: string; onSearchChange: (search: string) => void; searchLabel: string
    pagination: PaginationMetadata | null; paginationLabel: string; pageSize: number
    onPageChange: (page: number) => void; loading: boolean; loadingLabel: string
    selectedLabel?: string
    error?: string; onRetry: () => void; retryLabel: string
  }
  disabled?: boolean
  emptyOption?: { label: string; value: string } | null
  error?: string
  label?: string
  onChange: (restaurantId: string) => void
  options?: Array<{ label: string; value: string }>
  placeholder?: string
  required?: boolean
  restaurants?: Restaurant[]
  value: string
}
