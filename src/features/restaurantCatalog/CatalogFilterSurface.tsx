import { useEffect, useState, type ReactNode } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { CatalogFiltersDialog } from './CatalogFiltersDialog'

export function CatalogFilterSurface({ children, open, setOpen, count, pending = false }: { children: ReactNode; open: boolean; setOpen: (value: boolean) => void; count: number; pending?: boolean }) {
  const { t } = useTranslation(), [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 760px)').matches)
  useEffect(() => { const media = window.matchMedia('(max-width: 760px)'), change = () => { setMobile(media.matches); if (!media.matches) setOpen(false) }; media.addEventListener('change', change); return () => media.removeEventListener('change', change) }, [setOpen])
  return mobile ? <><button className="catalog-mobile-trigger" type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}><SlidersHorizontal size={18} aria-hidden="true" />{t('ui.catalogFilters.filters')}{count ? <span>{count}</span> : null}{pending ? <small>{t('ui.catalogFilters.notApplied')}</small> : null}</button>{open ? <CatalogFiltersDialog close={() => setOpen(false)}>{children}</CatalogFiltersDialog> : null}</> : <aside className="catalog-filter-panel"><h2 className="catalog-panel-title"><SlidersHorizontal size={18} aria-hidden="true" />{t('ui.catalogFilters.filters')}{count ? <span>{count}</span> : null}</h2>{children}</aside>
}
