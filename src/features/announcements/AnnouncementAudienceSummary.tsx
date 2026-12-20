import { useTranslation } from 'react-i18next'
import { roleLabel } from '../../shared/i18n/roleLabel'

export function AnnouncementAudienceSummary({ restaurantId, roleIds }: { restaurantId: number | null; roleIds: number[] }) {
  const { t } = useTranslation(), staff = roleIds.filter(role => [2, 3, 4, 6].includes(role))
  return <section className="announcement-audience-summary" aria-live="polite">
    <h3>{t('ui.announcementEditor.visibleAudience')}</h3>
    <p>{t('ui.announcementEditor.relatedRestaurant')}: <strong>{restaurantId ? t('ui.announcements.restaurantReference', { id: restaurantId }) : t('ui.announcements.allRestaurants')}</strong></p>
    {roleIds.includes(5) ? <p>{t('ui.announcementEditor.customerAudience')}</p> : null}
    {staff.length ? <p>{t(restaurantId ? 'ui.announcementEditor.staffAudience' : 'ui.announcementEditor.globalStaffAudience', { roles: staff.map(role => roleLabel(role)).join(', '), id: restaurantId })}</p> : null}
    {roleIds.includes(1) ? <p>{t('ui.announcementEditor.adminAudience')}</p> : null}
    {!roleIds.length ? <p>{t('ui.announcementEditor.rolesRequired')}</p> : null}
  </section>
}
