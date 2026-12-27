import type { PaginatedResponse } from '../../api/responseUtils'

export type PaginationMetadata = Pick<PaginatedResponse<unknown>, 'pageIndex' | 'totalPages' | 'totalCount' | 'hasPreviousPage' | 'hasNextPage'>
