import { Star } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import type { CatalogFilterControlsProps } from './CatalogFilterControlsProps'
import type { CatalogMinimumRating } from './CatalogMinimumRating'

export function CatalogFilterControls({ draft, update, groups, groupsLoading, groupsError, retryGroups, invalidMaximum, maximumInput, clearInvalid, pending, clear }: CatalogFilterControlsProps) {
  const { t, i18n } = useTranslation(), id = useId()
  const text = (key: string, options?: Record<string, unknown>) => t('ui.catalogFilters.' + key, options)
  const missingGroup = Boolean(draft.groupId && !groups?.some(group => String(group.id) === draft.groupId))
  return <div className="catalog-filter-fields">
    <label className="catalog-open-option"><span>{text('openNow')}</span><input form="catalog-filters" type="checkbox" role="switch" checked={draft.openNow} onChange={event => update({ ...draft, openNow: event.target.checked })} /></label>
    <fieldset className="catalog-rating-options"><legend>{text('rating')}</legend>
      {(['', '4.5', '4', '3'] as CatalogMinimumRating[]).map(value => <label key={value || 'all'}><input form="catalog-filters" type="radio" name="catalog-minimum-rating" value={value} checked={draft.minimumRating === value} onChange={() => update({ ...draft, minimumRating: value })} />{value ? <><Star size={15} aria-hidden="true" fill="currentColor" /><span>{text('ratingMinimum', { rating: new Intl.NumberFormat(i18n.resolvedLanguage, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Number(value)) })}</span></> : <span>{text('all')}</span>}</label>)}
    </fieldset>
    <fieldset><legend><span>{text('deposit')}</span><span className="catalog-today-label">{text('today')}</span></legend>
      {(['all', 'free', 'maximum'] as const).map(mode => <label key={mode}><input form="catalog-filters" type="radio" name="catalog-deposit-mode" value={mode} checked={draft.depositMode === mode} onChange={() => { update({ ...draft, depositMode: mode }); clearInvalid() }} /><span>{text(mode)}</span></label>)}
    </fieldset>
    {draft.depositMode === 'maximum' ? <div className="catalog-maximum-fields"><label htmlFor="catalog-maximum">{text('maximumLabel')}</label>
      <input ref={maximumInput} form="catalog-filters" id="catalog-maximum" inputMode="decimal" type="text" value={draft.maximum} aria-invalid={invalidMaximum} aria-describedby={invalidMaximum ? 'catalog-maximum-error' : undefined} onChange={event => { update({ ...draft, maximum: event.target.value }); clearInvalid() }} />
      {invalidMaximum ? <p id="catalog-maximum-error" className="catalog-field-error" role="alert">{text('invalidMaximum')}</p> : null}
    </div> : null}
    <label htmlFor="catalog-group">{text('group')}</label><select id="catalog-group" form="catalog-filters" value={draft.groupId} disabled={groupsLoading} onChange={event => update({ ...draft, groupId: event.target.value })}>
      <option value="">{text('all')}</option>{missingGroup ? <option value={draft.groupId}>{text('groupUnavailable')} ({draft.groupId})</option> : null}
      {groups?.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
    </select>
    {groupsLoading ? <p className="catalog-field-hint" role="status">{text('groupsLoading')}</p> : null}
    {groupsError ? <div className="catalog-metadata-error" role="alert"><p>{text('groupsFailed')}</p><button type="button" onClick={retryGroups}>{text('retry')}</button></div> : null}
    {groups?.length === 0 ? <p className="catalog-field-hint">{text('groupsEmpty')}</p> : null}
    <footer className="catalog-filter-actions"><p id={`${id}-draft`} className="catalog-draft-state" role="status">{pending ? text('notApplied') : ''}</p>
      <button form="catalog-filters" className="catalog-primary catalog-apply" type="submit" data-pending={pending} aria-describedby={pending ? `${id}-draft` : undefined}>{text('apply')}</button>
      <button className="catalog-clear" type="button" onClick={clear}>{text('clear')}</button>
    </footer>
  </div>
}
