import { View } from 'lucide-react'
import { useState } from 'react'
import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { TablePanoramaDialog } from './TablePanoramaDialog'
import type { PanoramaViewTarget } from './types/PanoramaViewTarget'

export function TablePanoramaEntry({ target, className = '', label, focusFallback }: {
  target: PanoramaViewTarget | null; className?: string; label?: string; focusFallback?: RefObject<HTMLElement | null>
}) {
  const { t } = useTranslation(), [openKey, setOpenKey] = useState<string | null>(null)
  if (!target || !target.current()) return null
  return <><button type="button" className={`table-panorama-entry ${className}`} aria-haspopup="dialog" onClick={event => {
    if (!target.current()) return
    event.currentTarget.focus({ preventScroll: true })
    setOpenKey(target.key)
  }} aria-label={label ? `${label} · ${target.tableName}` : t('ui.tablePanorama.viewForTable', { table: target.tableName })}><View size={18} strokeWidth={1.8} aria-hidden="true" />{label ?? t('ui.tablePanorama.view')}</button>
    {openKey === target.key ? <TablePanoramaDialog key={target.key} target={target} close={() => setOpenKey(null)} focusFallback={focusFallback} /> : null}
  </>
}
