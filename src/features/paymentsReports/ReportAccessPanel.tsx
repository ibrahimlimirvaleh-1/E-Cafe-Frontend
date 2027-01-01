import { useId } from 'react'
import type { DashboardReportWindow } from '../../shared/api/types/DashboardReportWindow'
import type { DashboardTranslate } from '../../pages/admin/dashboardFormatting'
import type { ReportAccessOptions } from './types/ReportAccessOptions'

export function ReportAccessPanel({ access, window, onSelect, onReset, t }: {
  access?: ReportAccessOptions
  window?: DashboardReportWindow | null
  onSelect: (value: DashboardReportWindow) => void
  onReset?: () => void
  t: DashboardTranslate
}) {
  const titleId = useId()
  if (!access && !window && !onReset) return null
  const utc = (value: string) => <time dateTime={value}>{value.replace('T', ' ').replace(/(?:Z|\+00:00)$/, ' UTC')}</time>
  return <section className="report-access" aria-labelledby={titleId}>
    <h3 id={titleId}>{t(access ? 'reportAccess.choose' : window ? 'reportAccess.applied' : 'reportAccess.period')}</h3>
    {access ? <>
      <p role="status">{t('reportAccess.separated')}</p>
      <div className="report-access-options">
        {access.windows.map(option => <button type="button" className="payments-v2-secondary" key={option.startUtc} onClick={() => onSelect(option)}>
          <span>{t('reportAccess.start')}: {utc(option.startUtc)}</span>
          <span>{t('reportAccess.endExclusive')}: {utc(option.endUtc)}</span>
        </button>)}
      </div>
    </> : window ? <p>{t('reportAccess.start')}: {utc(window.startUtc)} · {t('reportAccess.endExclusive')}: {utc(window.endUtc)}</p> : null}
    {onReset ? <button type="button" className="payments-v2-secondary" onClick={onReset}>{t('reportAccess.reset')}</button> : null}
  </section>
}
