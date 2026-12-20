import type { CurrentUser } from '../../shared/auth/jwt'

export function managerFeedbackAccess(user: CurrentUser | null | undefined, restaurantId: number) {
  return user?.roleId === '3' && user.restaurantId === String(restaurantId) && user.profiles.some(profile => profile.restaurantId === String(restaurantId) && profile.roleId === '3' && profile.isActive !== false) && user.permissions.some(value => value === 'ManageCustomerFeedback' || value === '34')
}
export function platformFeedbackAccess(user: CurrentUser | null | undefined, globalRoleId: string | undefined) {
  return user?.roleId === '1' && globalRoleId === '1' && user.permissions.some(value => value === 'ManagePlatformFeedback' || value === '35')
}
