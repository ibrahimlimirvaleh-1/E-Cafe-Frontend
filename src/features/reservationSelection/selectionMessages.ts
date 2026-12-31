import { ApiError } from '../../shared/api/httpClient'

export function selectionErrorCode(error: ApiError) {
  const code = String(error.code)
  return ({ '5138': 'PreselectionFlowNotReady', '5139': 'PreselectionDisabled', '5141': 'PreselectionRequestInvalid', '5142': 'PreselectionRevisionConflict', '5143': 'PreselectionRequestConflict', '5144': 'PreselectionReadOnly', '5145': 'PreselectionItemUnavailable', '5146': 'PreselectionRequestNotFound', '5213': 'PackageModuleUnavailable' } as Record<string, string>)[code] ?? code
}

export function selectionRejectionKey(error: unknown) {
  if (!(error instanceof ApiError)) return null
  return ({ PreselectionRequestInvalid: 'invalidDraft', PreselectionRevisionConflict: 'conflictHint', PreselectionRequestConflict: 'invalidDraft', PreselectionReadOnly: 'readonlyHint', PreselectionItemUnavailable: 'removedHint', PreselectionDisabled: 'reduceHint', PreselectionFlowNotReady: 'readonlyHint' } as Record<string, string>)[selectionErrorCode(error)] ?? null
}
