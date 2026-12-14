import { useAuth } from '../../shared/auth/AuthContext'
import { hasPermission, RoleIds } from '../../shared/auth/authz'
import { decodeJwtPayload } from '../../shared/auth/jwt'
import { getAccessToken } from '../../shared/auth/tokenStorage'
import { ConversionPanel } from './ConversionPanel'
import { ProductPhotosProvider } from '../productPhotos/ProductPhotosProvider'
import type { ConversionEntryProps } from './types/ConversionEntryProps'

export function OrderConversionEntry(props: ConversionEntryProps) {
  const auth = useAuth(), role = auth.user?.roleId, claims = decodeJwtPayload(getAccessToken()), ownRestaurant = auth.user?.restaurantId === String(props.restaurantId)
  const customer = props.viewer === 'customer' && role === RoleIds.Customer
  const waiter = props.viewer === 'waiter' && ownRestaurant && role === RoleIds.Waiter && hasPermission(auth.user, 'ManageOrders')
  const restaurant = props.viewer === 'restaurant' && ownRestaurant &&
    (role === RoleIds.Owner || role === RoleIds.Manager) && hasPermission(auth.user, 'ManageReservations')
  const allowed = auth.isAuthReady && auth.isProfileVerified && (customer || waiter || restaurant)
  if (!allowed || !auth.user || typeof claims?.sessionId !== 'string' || !claims.sessionId) return null
  const scope = { userId: auth.user.userId, sessionId: claims.sessionId, restaurantId: props.restaurantId, reservationId: props.reservationId }
  return <ProductPhotosProvider key={`${auth.scopeRevision}:${props.viewer}:${JSON.stringify(scope)}`} restaurantId={scope.restaurantId}><ConversionPanel {...props} scope={scope} /></ProductPhotosProvider>
}
