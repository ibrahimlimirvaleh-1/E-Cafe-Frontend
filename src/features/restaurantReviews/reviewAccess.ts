import type { CurrentUser } from '../../shared/auth/jwt'
import { hasPermission } from '../../shared/auth/authz'

export function customerReviewAccess(user: CurrentUser | null, globalRoleId: string | undefined) {
  return user?.roleId === '5' && globalRoleId === '5'
}
export function managerReviewAccess(user: CurrentUser | null, restaurantId: number) {
  return user?.roleId === '3' && user.restaurantId === String(restaurantId) && hasPermission(user, 'EditRestaurantInfo')
}
export function moderationReviewAccess(user: CurrentUser | null, globalRoleId: string | undefined) {
  return user?.roleId === '1' && globalRoleId === '1' && user.permissions.some(permission => permission === 'ModerateRestaurantReviews' || permission === '33')
}
