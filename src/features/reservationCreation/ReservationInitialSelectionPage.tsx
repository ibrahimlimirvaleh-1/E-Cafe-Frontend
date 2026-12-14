import { useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../shared/auth/AuthContext'
import { RoleIds } from '../../shared/auth/authz'
import { decodeJwtPayload } from '../../shared/auth/jwt'
import { getAccessToken } from '../../shared/auth/tokenStorage'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { InitialSelectionBooking } from './InitialSelectionBooking'

export function ReservationInitialSelectionPage() {
  const auth = useAuth(), { t } = useTranslation(), { restaurantId = '' } = useParams(), [params] = useSearchParams(), claims = decodeJwtPayload(getAccessToken())
  const rid = Number(restaurantId), tableId = Number(params.get('tableId')), reservedAt = params.get('reservedAt') || '', peopleCount = Number(params.get('peopleCount'))
  const valid = [rid, tableId, peopleCount].every(n => Number.isSafeInteger(n) && n > 0 && n <= 2147483647) && peopleCount <= 100 && /(Z|[+-]\d{2}:\d{2})$/i.test(reservedAt) && Number.isFinite(Date.parse(reservedAt))
  if (!valid || !auth.user || auth.user.roleId !== RoleIds.Customer || !auth.isAuthReady || !auth.isProfileVerified || typeof claims?.sessionId !== 'string' || !claims.sessionId) return <main className="page"><StatusMessage tone="warning" autoHideMs={false}>{t('ui.reservationCreate.invalidBooking')}</StatusMessage></main>
  const scope = { userId: auth.user.userId, sessionId: claims.sessionId, restaurantId: rid, tableId, reservedAt, peopleCount }
  return <InitialSelectionBooking key={`${auth.scopeRevision}:${JSON.stringify(scope)}`} scope={scope} />
}
