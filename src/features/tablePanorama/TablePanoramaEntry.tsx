import { View } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TablePanoramaDialog } from './TablePanoramaDialog'
import type { PanoramaViewTarget } from './types/PanoramaViewTarget'

export function TablePanoramaEntry({ target, className = '' }: { target: PanoramaViewTarget | null; className?: string }) {
  const { t } = useTranslation(), [openKey, setOpenKey] = useState<string | null>(null)
  if (!target || !target.current()) return null
  return <><button type="button" className={`table-panorama-entry ${className}`} onClick={() => setOpenKey(target.key)} aria-label={t('ui.tablePanorama.viewForTable', { table: target.tableName })}><View size={18} strokeWidth={1.8} aria-hidden="true" />{t('ui.tablePanorama.view')}</button>
    {openKey === target.key ? <TablePanoramaDialog key={target.key} target={target} close={() => setOpenKey(null)} /> : null}
  </>
}
