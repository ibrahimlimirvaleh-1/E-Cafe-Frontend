import { ChevronDown, Search } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import { TextField } from '../../shared/ui/FormField'
import { AnnouncementDialog } from './AnnouncementDialog'
import { announcementApi } from './announcementApi'
import type { AnnouncementRestaurant } from './types/AnnouncementRestaurant'
import type { AnnouncementRestaurantFieldProps } from './types/AnnouncementRestaurantFieldProps'

export function AnnouncementRestaurantField({ value, label, disabled, current, onChange, onValidityChange }: AnnouncementRestaurantFieldProps) {
  const { t } = useTranslation()
  const selectedIdLabel = useId()
  const labelId = useId(), valueId = useId(), popupId = useId(), [open, setOpen] = useState(false)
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
  const selectedRow = selected || rows.find(row => row.id === value)
  const name = value === null ? t('ui.announcements.allRestaurants') : selectedRow ? `${selectedRow.name} (#${selectedRow.id})` : t('ui.announcements.restaurantReference', { id: value })
  function choose(id: number | null) { if (disabled || !valid()) return; onChange(id); setOpen(false) }
  return <div className="announcement-restaurant-field">
    <span id={labelId} className="announcement-field-label">{label ?? t('ui.announcements.restaurant')}</span>
    <button type="button" role="combobox" data-selected-id={value ?? ''} aria-labelledby={`${labelId} ${valueId}`} aria-describedby={showSelectedId ? selectedIdLabel : undefined} aria-controls={popupId} aria-haspopup="dialog" aria-expanded={open} aria-invalid={selectedError} disabled={disabled} className="announcement-restaurant-trigger" onClick={() => setOpen(true)} onKeyDown={event => { if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setOpen(true) } }}><span id={valueId}>{name}</span><ChevronDown size={18} aria-hidden="true" /></button>
    {showSelectedId ? <small id={selectedIdLabel} className="announcement-restaurant-id">{t('ui.announcements.restaurantReference', { id: value })}</small> : null}
    {selectedError ? <div className="announcement-field-error"><p role="alert">{t('ui.announcements.restaurantUnavailable', { id: value })}</p><Button type="button" variant="ghost" disabled={disabled} onClick={() => setRetry(value => value + 1)}>{t('ui.announcements.refresh')}</Button></div> : null}
    {open && !disabled ? <AnnouncementDialog id={popupId} title={t('ui.announcementEditor.selectRestaurant')} onClose={() => setOpen(false)}><div>
    <div className="announcement-restaurant-search"><TextField type="search" label={t('ui.announcements.restaurantSearch')} maxLength={120} value={search} disabled={disabled} onChange={event => setSearch(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); setRows([]); setQuery(search.trim()); void load(undefined, search.trim()) } }} />
      <Button type="button" variant="secondary" disabled={disabled || loading} title={t('ui.announcements.restaurantSearch')} aria-label={t('ui.announcements.restaurantSearch')} onClick={() => { setRows([]); setQuery(search.trim()); void load(undefined, search.trim()) }}><Search size={18} aria-hidden="true" /></Button></div>
    <div className="announcement-restaurant-options" role="listbox" aria-label={t('ui.announcements.restaurant')} onKeyDown={event => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
      event.preventDefault()
      const options = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role=option]'))
      const index = options.indexOf(document.activeElement as HTMLButtonElement)
      const target = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length
      options[target]?.focus()
    }}>
      <button type="button" role="option" aria-selected={value === null} data-restaurant-id="" onClick={() => choose(null)}>{t('ui.announcements.allRestaurants')}</button>
      {visibleRows.map(row => <button type="button" role="option" aria-selected={value === row.id} data-restaurant-id={row.id} key={row.id} onClick={() => choose(row.id)}>{row.name} (#{row.id})</button>)}
    </div>
    {loading ? <p role="status">{t('ui.announcements.loading')}</p> : null}
    {error ? <p role="alert">{t('ui.announcements.restaurantsFailed')} <Button type="button" variant="ghost" disabled={disabled || loading} onClick={() => void load()}>{t('ui.announcements.refresh')}</Button></p> : null}
    {next && !error ? <Button type="button" variant="ghost" disabled={disabled || loading} onClick={() => void load(next)}>{t('ui.announcements.moreRestaurants')}</Button> : null}
    </div></AnnouncementDialog> : null}
  </div>
}
