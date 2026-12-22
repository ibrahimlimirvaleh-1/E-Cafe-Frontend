import { ArrowRight, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Table } from '../../entities/types'
import { TablePanoramaEntry } from '../../features/tablePanorama/TablePanoramaEntry'
import type { PanoramaViewTarget } from '../../features/tablePanorama/types/PanoramaViewTarget'
import { SafeImage } from '../../shared/ui/SafeImage'
import './profile-table-card.css'

export function ProfileTableCard({ table, target }: { table: Table; target: PanoramaViewTarget | null }) {
  const { t } = useTranslation()
  const [failedImage, setFailedImage] = useState<string | null>(null)
  const image = table.image && table.image !== failedImage ? table.image : null
  const name = table.name || `${t('ui.pages.customer.table_selection_page.masa_058c4c')} ${table.number}`
  return <article className={`choice-card profile-table-card${image ? ' has-photo' : ''}`}>
    <div className="profile-table-main">
      {image ? <div className="profile-table-thumbnail"><SafeImage src={image} alt={name} loading="lazy" onError={() => setFailedImage(image)} /></div> : null}
      <div className="profile-table-identity">
        <div className="profile-table-name-row"><strong>{name}</strong><small className={`restaurant-profile-table-status${table.status === 'Available' ? ' is-available' : ''}`}>{t(`ui.adminFlow.tableStatus.${table.status}`, { defaultValue: table.status })}</small></div>
        <span className="profile-table-capacity"><UsersRound size={15} aria-hidden="true" />{t('ui.count.guests', { count: table.capacity })}</span>
      </div>
    </div>
    {target && target.current() ? <div className="profile-table-panorama-action"><TablePanoramaEntry target={target} /><ArrowRight className="profile-table-panorama-arrow" size={16} strokeWidth={1.8} aria-hidden="true" /></div> : null}
  </article>
}
