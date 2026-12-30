import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError, normalizeCaughtApiError } from '../../shared/api/httpClient'
import { useAuth } from '../../shared/auth/AuthContext'
import { RoleIds, isPlatformAdmin } from '../../shared/auth/authz'

export function usePackageMutation() {
  const { t } = useTranslation()
  const { user, isCurrentSession, scopeRevision } = useAuth()
  const mounted = useRef(true)
  const running = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [needsRefresh, setNeedsRefresh] = useState(false)

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  async function run<T>(operation: () => Promise<T>, onSuccess: (result: T) => void) {
    if (!user || !isPlatformAdmin(user) || running.current || needsRefresh) return
    const current = () => mounted.current && isCurrentSession(user.userId, scopeRevision.split(':')[0], RoleIds.PlatformAdmin, user.restaurantId)
    if (!current()) return
    running.current = true
    setBusy(true)
    setError('')
    try {
      const result = await operation()
      if (current()) onSuccess(result)
    } catch (cause) {
      if (!current()) return
      const changed = cause instanceof ApiError && cause.code === 'PackageChanged'
      setNeedsRefresh(changed)
      setError(changed ? t('ui.packageCatalog.catalogChanged') : normalizeCaughtApiError(cause, t('ui.packageCatalog.saveFailed')).message)
    } finally {
      running.current = false
      if (current()) setBusy(false)
    }
  }

  return { busy, error, needsRefresh, run, clearError: () => { if (!needsRefresh) setError('') } }
}
