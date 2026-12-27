import { useLocation, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../shared/auth/AuthContext'
import { RoleIds } from '../../shared/auth/authz'
import { decodeJwtPayload } from '../../shared/auth/jwt'
import { getAccessToken } from '../../shared/auth/tokenStorage'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { InitialSelectionBooking } from './InitialSelectionBooking'
import { InitialSelectionRecovery } from './InitialSelectionRecovery'
import { validSelectionRequestId } from '../reservationSelection/selectionContracts'

export function ReservationInitialSelectionPage({ bookingTableId, onClose }: { bookingTableId?: string; onClose?: () => void } = {}) {
  const auth = useAuth(), { t } = useTranslation(), { restaurantId = '' } = useParams(), [params] = useSearchParams(), claims = decodeJwtPayload(getAccessToken())
  const { state } = useLocation()
  const recoveryOnly = !onClose && params.get('recover') === '1'
  const recoveryRequestId = state?.initialSelectionRequestId
  const rid = Number(restaurantId), tableId = Number(bookingTableId ?? params.get('tableId')), reservedAt = params.get('reservedAt') || '', peopleCount = Number(params.get('peopleCount'))
  const valid = [rid, tableId, peopleCount].every(n => Number.isSafeInteger(n) && n > 0 && n <= 2147483647) && peopleCount <= 100 && /(Z|[+-]\d{2}:\d{2})$/i.test(reservedAt) && Number.isFinite(Date.parse(reservedAt))
  const Container = onClose ? 'div' : 'main'
  if (!valid || (recoveryOnly && !validSelectionRequestId(recoveryRequestId)) || !auth.user || auth.user.roleId !== RoleIds.Customer || !auth.isAuthReady || !auth.isProfileVerified || typeof claims?.sessionId !== 'string' || !claims.sessionId) return <Container className="page"><StatusMessage tone="warning" autoHideMs={false}>{t('ui.reservationCreate.invalidBooking')}</StatusMessage></Container>
  const scope = { userId: auth.user.userId, sessionId: claims.sessionId, restaurantId: rid, tableId, reservedAt, peopleCount }
  const scopeKey = `${auth.scopeRevision}:${JSON.stringify(scope)}`
  if (recoveryOnly) return <InitialSelectionRecovery key={`${scopeKey}:${recoveryRequestId}`} scope={scope} requestId={recoveryRequestId} />
  return <InitialSelectionBooking key={scopeKey} scope={scope} onClose={onClose} />
}
