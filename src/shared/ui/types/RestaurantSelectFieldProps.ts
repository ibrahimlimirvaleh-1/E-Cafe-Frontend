import type { Restaurant } from '../../../entities/types'

export type RestaurantSelectFieldProps = {
  remote?: {
    search: string; onSearchChange: (search: string) => void; searchLabel: string
    pageIndex: number; totalPages: number; hasPreviousPage: boolean; hasNextPage: boolean
    onPageChange: (page: number) => void; loading: boolean; loadingLabel: string
    previousLabel: string; nextLabel: string; selectedLabel?: string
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
