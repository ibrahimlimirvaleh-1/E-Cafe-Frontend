import { ChevronLeft, ChevronRight } from 'lucide-react'
import { type MouseEvent, useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { PaginationControlsProps } from './types/PaginationControlsProps'
import './pagination-controls.css'

function visiblePages(pageIndex: number, totalPages: number) {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, index) => index + 1)
  }

  if (pageIndex <= 3) {
    return [1, 2, 3, 'ellipsis', totalPages] as const
  }

  if (pageIndex >= totalPages - 2) {
    return [1, 'ellipsis', totalPages - 2, totalPages - 1, totalPages] as const
  }

  return [1, 'ellipsis-left', pageIndex - 1, pageIndex, pageIndex + 1, 'ellipsis-right', totalPages] as const
}

export function PaginationControls({
  ariaLabel,
  hasNextPage,
  hasPreviousPage,
  onPageChange,
  onPageSizeChange,
  pageIndex,
  pageSize,
  pageSizeOptions = [10, 20, 50],
  busy = false,
  totalCount,
  totalPages,
}: PaginationControlsProps) {
  const { i18n } = useTranslation()
  const root = useRef<HTMLElement>(null)
  const focusRequest = useRef<HTMLButtonElement | null>(null)
  useLayoutEffect(() => {
    const trigger = focusRequest.current
    const nav = root.current
    if (!trigger || !nav) return
    focusRequest.current = null
    const active = document.activeElement
    if (active !== document.body && !nav.contains(active)) return
    if (active === trigger && !trigger.disabled && trigger.getClientRects().length) return
    const current = Array.from(nav.querySelectorAll<HTMLElement>('[aria-current="page"], .pagination-size-select'))
      .find(element => element.getClientRects().length)
    const focusTarget = current ?? nav
    focusTarget.focus({ preventScroll: true })
  }, [pageIndex])

  const hasSizeControl = pageSize !== undefined && onPageSizeChange !== undefined
  const multiplePages = totalPages > 1
  const hasCount = totalCount !== undefined && totalCount > 0
  if (totalCount === 0 || (!multiplePages && !hasCount)) return null

  const number = new Intl.NumberFormat(i18n.resolvedLanguage || i18n.language)
  const start = pageSize && hasCount ? (pageIndex - 1) * pageSize + 1 : undefined
  const end = pageSize && hasCount ? Math.min(pageIndex * pageSize, totalCount) : undefined
  const countLabel = hasCount && start !== undefined && end !== undefined && start <= end
    ? i18n.t('ui.pagination.range', { start: number.format(start), end: number.format(end), total: number.format(totalCount) })
    : hasCount ? i18n.t('ui.pagination.total', { total: number.format(totalCount) }) : null

  function goTo(event: MouseEvent<HTMLButtonElement>, target: number) {
    if (busy || target < 1 || target > totalPages || target === pageIndex) return
    focusRequest.current = event.currentTarget === document.activeElement ? event.currentTarget : null
    onPageChange(target)
  }

  return (
    <nav ref={root} className="pagination-row pagination-modern" aria-label={ariaLabel} aria-busy={busy || undefined} tabIndex={-1}>
      <div className="pagination-layout">
        {multiplePages ? <div className="pagination-navigation">
          <button
            className="pagination-arrow"
            disabled={!hasPreviousPage || pageIndex <= 1}
            aria-disabled={busy || undefined}
            aria-label={i18n.t('ui.shared.ui.pagination_controls.evvelki_sehife_f04d3f')}
            onClick={event => goTo(event, pageIndex - 1)}
            type="button"
          ><ChevronLeft size={16} aria-hidden="true" /></button>
          <div className="pagination-pages">{visiblePages(pageIndex, totalPages).map(page => typeof page === 'number' ? (
            <button key={page} type="button" className={`pagination-page${page === pageIndex ? ' active' : ''}`}
              aria-current={page === pageIndex ? 'page' : undefined}
              aria-disabled={busy || undefined}
              aria-label={i18n.t('ui.pagination.page', { page: number.format(page) })}
              onClick={event => goTo(event, page)}>{number.format(page)}</button>
          ) : <span key={page} className="pagination-ellipsis" aria-hidden="true">{'\u2026'}</span>)}</div>
          <span className="pagination-position" aria-current="page" tabIndex={-1}>
            {i18n.t('ui.pagination.position', { page: number.format(pageIndex), total: number.format(totalPages) })}
          </span>
          <button
            className="pagination-arrow"
            disabled={!hasNextPage || pageIndex >= totalPages}
            aria-disabled={busy || undefined}
            aria-label={i18n.t('ui.shared.ui.pagination_controls.novbeti_sehife_b7c4a2')}
            onClick={event => goTo(event, pageIndex + 1)}
            type="button"
          ><ChevronRight size={16} aria-hidden="true" /></button>
        </div> : null}
        {countLabel ? <span className="pagination-summary">{countLabel}</span> : null}
        {hasSizeControl ? <label className="pagination-size">
          <span>{i18n.t('ui.pagination.size')}</span>
          <select className="pagination-size-select" value={pageSize}
            disabled={busy} onChange={event => onPageSizeChange(Number(event.target.value))}
            aria-label={i18n.t('ui.shared.ui.pagination_controls.sehife_olcusu_5e070b')}>
            {pageSizeOptions.map(option => <option key={option} value={option}>{number.format(option)}</option>)}
          </select>
        </label> : null}
      </div>
    </nav>
  )
}
