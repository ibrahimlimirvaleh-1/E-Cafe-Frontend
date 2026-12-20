import type { CurrentUser } from '../../../shared/auth/jwt'

export interface FeedbackAudienceStrategy {
  readonly canAccess: (user: CurrentUser | null | undefined, globalRoleId: string | undefined, restaurantId: number | null) => boolean
  readonly root: (restaurantId: number | null) => string
}
