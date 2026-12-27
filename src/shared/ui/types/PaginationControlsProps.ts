export type PaginationControlsProps = {
  ariaLabel: string
  hasNextPage: boolean
  hasPreviousPage: boolean
  pageIndex: number
  pageSize?: number
  pageSizeOptions?: number[]
  busy?: boolean
  totalCount?: number
  totalPages: number
  onPageChange: (pageNumber: number) => void
  onPageSizeChange?: (pageSize: number) => void
}
