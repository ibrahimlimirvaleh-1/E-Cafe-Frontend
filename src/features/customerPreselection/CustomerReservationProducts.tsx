import { useAuth } from '../../shared/auth/AuthContext'
import { RoleIds } from '../../shared/auth/authz'
import { decodeJwtPayload } from '../../shared/auth/jwt'
import { getAccessToken } from '../../shared/auth/tokenStorage'
import { CustomerProductsFlow } from './CustomerProductsFlow'
import { ProductPhotosProvider } from '../productPhotos/ProductPhotosProvider'
import type { CustomerReservationProductsProps } from './types/CustomerReservationProductsProps'
import './customer-preselection.css'

export function CustomerReservationProducts(props: CustomerReservationProductsProps) {
  const auth = useAuth(), claims = decodeJwtPayload(getAccessToken())
  if (!auth.isAuthReady || !auth.isProfileVerified || !auth.user || auth.user.roleId !== RoleIds.Customer || typeof claims?.sessionId !== 'string' || !claims.sessionId) return null
  const scope = { userId: auth.user.userId, sessionId: claims.sessionId, reservationId: props.reservation.id, restaurantId: props.reservation.restaurantId }
  return <ProductPhotosProvider key={`${auth.scopeRevision}:${JSON.stringify(scope)}`} restaurantId={scope.restaurantId}><CustomerProductsFlow {...props} scope={scope} /></ProductPhotosProvider>
}
