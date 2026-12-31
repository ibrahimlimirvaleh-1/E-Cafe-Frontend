import { useEffect, useState } from 'react'
import { ecafeApi } from '../../shared/api/ecafeApi'
import { useAuth } from '../../shared/auth/AuthContext'
import { RoleIds } from '../../shared/auth/authz'
import { i18n } from '../../shared/i18n/i18n'
import type { ContractPricing } from './ContractPricing'
import type { ContractQuoteRequest } from './ContractQuoteRequest'

export function useContractQuote(restaurantId: string, request: ContractQuoteRequest | null,
  monthlyPrice: number | undefined, revision: number) {
  const { user, scopeRevision, isCurrentSession } = useAuth()
  const [result, setResult] = useState<{ key: string; pricing?: ContractPricing; error?: Error }>()
  const key = request && user && monthlyPrice !== undefined
    ? JSON.stringify([scopeRevision, user.userId, restaurantId, revision, request]) : ''

  useEffect(() => {
    if (!key || !request || !user) return
    const controller = new AbortController()
    const current = () => !controller.signal.aborted &&
      isCurrentSession(user.userId, scopeRevision.split(':')[0], RoleIds.PlatformAdmin, user.restaurantId)
    const timer = window.setTimeout(async () => {
      if (!current()) return
      try {
        const pricing = await ecafeApi.contracts.quote(restaurantId, request, controller.signal)
        const fee = request.panoramaCaptureFee ?? (request.contractId ? undefined : 0)
        if (pricing.monthlyPrice !== monthlyPrice || (fee !== undefined && fee !== pricing.panoramaCaptureFee) ||
          (!request.panoramaAgreed && pricing.panoramaCaptureFee > 0)) {
          throw new Error(i18n.t('ui.packageCatalog.invalidQuote'))
        }
        if (current()) setResult({ key, pricing })
      } catch (cause) {
        if (current()) setResult({ key, error: cause instanceof Error
          ? cause : new Error(i18n.t('ui.packageCatalog.invalidQuote')) })
      }
    }, 200)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [key, isCurrentSession, monthlyPrice, request, restaurantId, scopeRevision, user])

  const current = key && result?.key === key ? result : undefined
  return { pricing: current?.pricing, error: current?.error, isLoading: Boolean(key && !current) }
}
