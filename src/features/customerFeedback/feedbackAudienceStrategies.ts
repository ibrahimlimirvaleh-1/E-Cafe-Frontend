import { managerFeedbackAccess, platformFeedbackAccess } from './feedbackAccess'
import { positive } from './feedbackValidation'
import type { FeedbackAudience } from './types/FeedbackAudience'
import type { FeedbackAudienceStrategy } from './types/FeedbackAudienceStrategy'

function requireScope(valid: boolean) {
  if (!valid) throw Error('Invalid feedback scope')
}

const strategies = Object.freeze<Readonly<Record<FeedbackAudience, FeedbackAudienceStrategy>>>({
  customer: {
    canAccess: (user, globalRoleId, restaurantId) => user?.roleId === '5' && globalRoleId === '5' && restaurantId === null,
    root: restaurantId => { requireScope(restaurantId === null); return '/feedback' },
  },
  manager: {
    canAccess: (user, globalRoleId, restaurantId) => globalRoleId !== '1' && positive(restaurantId) && managerFeedbackAccess(user, restaurantId),
    root: restaurantId => { requireScope(positive(restaurantId)); return '/restaurants/' + restaurantId + '/feedback' },
  },
  support: {
    canAccess: (user, globalRoleId, restaurantId) => platformFeedbackAccess(user, globalRoleId) && restaurantId === null,
    root: restaurantId => { requireScope(restaurantId === null); return '/admin/feedback/support' },
  },
  oversight: {
    canAccess: (user, globalRoleId) => platformFeedbackAccess(user, globalRoleId),
    root: restaurantId => { requireScope(restaurantId === null || positive(restaurantId)); return '/admin/feedback/oversight' },
  },
})
for (const strategy of Object.values(strategies)) Object.freeze(strategy)

export function getFeedbackAudienceStrategy(audience: FeedbackAudience): FeedbackAudienceStrategy | null {
  return Object.hasOwn(strategies, audience) ? strategies[audience] : null
}
