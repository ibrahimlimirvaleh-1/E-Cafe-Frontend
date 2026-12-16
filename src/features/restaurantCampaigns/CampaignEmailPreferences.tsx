import { useAuth } from '../../shared/auth/AuthContext'
import { RoleIds } from '../../shared/auth/authz'
import { CampaignEmailPreferenceEditor } from './CampaignEmailPreferenceEditor'

export function CampaignEmailPreferences() {
  const auth = useAuth()
  if (!auth.isAuthReady || !auth.isProfileVerified || auth.user?.roleId !== RoleIds.Customer) return null
  return <CampaignEmailPreferenceEditor key={`${auth.scopeRevision}:${auth.user.userId}:${auth.user.roleId}:${auth.user.restaurantId}`} />
}
