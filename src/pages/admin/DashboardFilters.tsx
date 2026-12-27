import { Store } from 'lucide-react'
import type { CurrentUser } from '../../shared/auth/jwt'
import type { DashboardPeriod, DashboardPaymentMode } from '../../shared/api/dashboardApi'
import type { DashboardTranslate } from './dashboardFormatting'
import type { DashboardState } from './useDashboardData'

type Props = {
  state: DashboardState
  user: CurrentUser | null
  t: DashboardTranslate
  showPaymentMode?: boolean
  financePeriods?: boolean
  hidePeriod?: boolean
}

const periods: DashboardPeriod[] = ['today', 'week', 'month', 'custom']
const paymentModes: DashboardPaymentMode[] = ['real', 'test']

function restaurantLabel(option: DashboardState['options'][number]) {
  return option.branchName ? `${option.name} · ${option.branchName}` : option.name
}

export function DashboardFilters({ state, user, t, showPaymentMode = true, financePeriods = false, hidePeriod = false }: Props) {
  const { view, filters, options } = state
  const missingSelectedId = options.some(option => option.id === filters.restaurantId) ? null : filters.restaurantId
  const activeProfileName = state.scopeReady && state.fixedRestaurantScope
    ? user?.profiles.find(profile => profile.restaurantId === user.restaurantId && profile.roleId === user.roleId && profile.isActive !== false)?.restaurantName
      || options.find(option => option.id === filters.restaurantId)?.name
    : undefined

  return (
    <>
      <div className="role-dashboard-toolbar">
        {state.scopeReady && !state.fixedRestaurantScope ? (
          <label className="role-dashboard-scope">
            <span>{t('dashboard.restaurant')}</span>
            <select
              value={filters.restaurantId ?? ''}
              disabled={state.reportMetadataBlocked}
              onChange={(event) => state.changeRestaurant(event.target.value ? Number(event.target.value) : null)}
            >
              <option value="">{t('dashboard.allRestaurants')}</option>
              {missingSelectedId !== null ? <option value={missingSelectedId}>{state.selectedOption ? restaurantLabel(state.selectedOption) : `#${missingSelectedId}`}</option> : null}
              {options.map((option) => (
                <option key={option.id} value={option.id}>
                  {restaurantLabel(option)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="role-dashboard-scope role-dashboard-fixed-scope">
            <span>{t('dashboard.restaurant')}</span>
            <strong><Store size={17} aria-hidden="true" />{activeProfileName || t('dashboard.currentRestaurant')}</strong>
          </div>
        )}

        {!hidePeriod ? <fieldset className="role-dashboard-segments">
          <legend>{t('dashboard.period')}</legend>
          {(financePeriods ? ['today', 'week', 'month', 'quarter', 'year', 'custom'] as DashboardPeriod[] : periods).map((option) => (
            <button key={option} type="button" aria-pressed={filters.period === option} onClick={() => state.changePeriod(option)}>
              {t(`dashboard.period.${option}`)}
            </button>
          ))}
        </fieldset> : null}

        {view !== 'manager' && showPaymentMode ? (
          <fieldset className="role-dashboard-segments role-dashboard-payment-mode">
            <legend>{t('dashboard.paymentMode')}</legend>
            {paymentModes.map((mode) => (
              <button key={mode} type="button" aria-pressed={filters.paymentMode === mode} onClick={() => state.changePaymentMode(mode)}>
                {t(`dashboard.mode.${mode}`)}
              </button>
            ))}
          </fieldset>
        ) : null}
      </div>

      {state.data?.hasMoreRestaurants && !state.fixedRestaurantScope ? (
        <p className="role-dashboard-scope-note" role="status">{t('dashboard.moreRestaurants')}</p>
      ) : null}

      {!hidePeriod && filters.period === 'custom' ? (
        <div className="role-dashboard-dates">
          <label>
            {t('dashboard.from')}
            <input type="date" value={filters.from} onChange={(event) => state.changeFrom(event.target.value)} />
          </label>
          <label>
            {t('dashboard.to')}
            <input type="date" min={filters.from || undefined} value={filters.to} onChange={(event) => state.changeTo(event.target.value)} />
          </label>
        </div>
      ) : null}

      {!hidePeriod && !state.validCustomRange ? (
        <p className="role-dashboard-hint" role="status">{t(state.dateError === 'tooLong' ? 'dashboardReports.rangeTooLong' : 'dashboard.selectDates')}</p>
      ) : null}
    </>
  )
}
