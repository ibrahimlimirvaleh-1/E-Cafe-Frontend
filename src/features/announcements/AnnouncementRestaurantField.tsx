import { Search } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import { SelectField, TextField } from '../../shared/ui/FormField'
import { announcementApi } from './announcementApi'
import type { AnnouncementRestaurant } from './types/AnnouncementRestaurant'

export function AnnouncementRestaurantField({ value, disabled, current, onChange, onValidityChange }: { value: number | null; disabled: boolean; current: () => boolean; onChange: (id: number | null) => void; onValidityChange: (valid: boolean) => void }) {
  const { t } = useTranslation()
  const selectedIdLabel = useId()
  const [search, setSearch] = useState(''), [query, setQuery] = useState(''), [rows, setRows] = useState<AnnouncementRestaurant[]>([])
  const [next, setNext] = useState<number | null>(null), [loading, setLoading] = useState(false), [error, setError] = useState(false)
  const [selected, setSelected] = useState<AnnouncementRestaurant | null>(null), [selectedError, setSelectedError] = useState(false), [retry, setRetry] = useState(0)
  const request = useRef<AbortController | null>(null), live = useRef(true), currentRef = useRef(current), validity = useRef(onValidityChange)
  const valueRef = useRef(value); valueRef.current = value
  currentRef.current = current; validity.current = onValidityChange
  const valid = () => live.current && currentRef.current()
  async function load(afterId?: number, requestedQuery = query) {
    request.current?.abort(); const controller = new AbortController(); request.current = controller
    setLoading(true); setError(false)
    try {
      const page = await announcementApi.restaurants(requestedQuery, afterId, controller.signal)
      if (!valid() || controller.signal.aborted || request.current !== controller) return
      setRows(previous => afterId ? [...previous, ...page.items] : page.items); setNext(page.hasMore ? page.nextAfterId : null)
    } catch { if (valid() && !controller.signal.aborted) setError(true) }
    finally { if (valid() && !controller.signal.aborted) setLoading(false) }
  }
  useEffect(() => { live.current = true; void load(); return () => { live.current = false; request.current?.abort() } }, [])
  useEffect(() => {
    const controller = new AbortController(); setSelected(null); setSelectedError(false); validity.current(value === null)
    if (value !== null) void announcementApi.restaurant(value, controller.signal).then(row => {
      if (valid() && !controller.signal.aborted && valueRef.current === value) { setSelected(row); validity.current(true) }
    }).catch(() => { if (valid() && !controller.signal.aborted && valueRef.current === value) { setSelectedError(true); validity.current(false) } })
    return () => controller.abort()
  }, [value, retry])
  const visibleRows = selected && !rows.some(row => row.id === selected.id) ? [selected, ...rows] : rows
  const showSelectedId = value !== null && value > 0 && !selectedError
  return <div className="announcement-restaurant-field">
    <SelectField label={t('ui.announcements.restaurant')} aria-label={t('ui.announcements.restaurant')} aria-describedby={showSelectedId ? selectedIdLabel : undefined} aria-invalid={selectedError} value={value ?? ''} disabled={disabled} onChange={event => onChange(event.target.value ? Number(event.target.value) : null)} error={selectedError ? t('ui.announcements.restaurantUnavailable', { id: value }) : undefined}>
      <option value="">{t('ui.announcements.allRestaurants')}</option>
      {value !== null && !visibleRows.some(row => row.id === value) ? <option value={value}>{t('ui.announcements.restaurantReference', { id: value })}</option> : null}
      {visibleRows.map(row => <option key={row.id} value={row.id}>{row.name} (#{row.id})</option>)}
    </SelectField>
    {showSelectedId ? <small id={selectedIdLabel} className="announcement-restaurant-id">{t('ui.announcements.restaurantReference', { id: value })}</small> : null}
    <div className="announcement-restaurant-search"><TextField type="search" label={t('ui.announcements.restaurantSearch')} maxLength={120} value={search} disabled={disabled} onChange={event => setSearch(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); setRows([]); setQuery(search.trim()); void load(undefined, search.trim()) } }} />
      <Button type="button" variant="secondary" disabled={disabled || loading} title={t('ui.announcements.restaurantSearch')} aria-label={t('ui.announcements.restaurantSearch')} onClick={() => { setRows([]); setQuery(search.trim()); void load(undefined, search.trim()) }}><Search size={18} aria-hidden="true" /></Button></div>
    {loading ? <p role="status">{t('ui.announcements.loading')}</p> : null}
    {error ? <p role="alert">{t('ui.announcements.restaurantsFailed')} <Button type="button" variant="ghost" disabled={disabled || loading} onClick={() => void load()}>{t('ui.announcements.refresh')}</Button></p> : null}
    {selectedError ? <Button type="button" variant="ghost" disabled={disabled} onClick={() => setRetry(value => value + 1)}>{t('ui.announcements.refresh')}</Button> : null}
    {next && !error ? <Button type="button" variant="ghost" disabled={disabled || loading} onClick={() => void load(next)}>{t('ui.announcements.moreRestaurants')}</Button> : null}
  </div>
}
