import { useEffect, useRef } from 'react'
import type { PaginationMetadata } from './types/PaginationMetadata'

export function usePaginationMetadata(page: PaginationMetadata | null, scope: string, loading: boolean) {
  const previous = useRef<{ scope: string; page: PaginationMetadata } | null>(null)
  useEffect(() => {
    if (!page) return
    const { pageIndex, totalPages, totalCount, hasPreviousPage, hasNextPage } = page
    previous.current = { scope, page: { pageIndex, totalPages, totalCount, hasPreviousPage, hasNextPage } }
  }, [page, scope])
  // Keep the same controls mounted during a page read, without retaining list rows or widening the scope.
  return page ?? (loading && previous.current?.scope === scope ? previous.current.page : null)
}
