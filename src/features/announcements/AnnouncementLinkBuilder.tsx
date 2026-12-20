import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import { SelectField } from '../../shared/ui/FormField'
import { AnnouncementRestaurantField } from './AnnouncementRestaurantField'
import { announcementTarget, destinationRoles } from './announcementApi'
import type { Destination } from './types/Destination'
import type { AnnouncementDraft } from './types/AnnouncementDraft'

export function AnnouncementLinkBuilder({ draft, disabled, current, onChange }: { draft: AnnouncementDraft; disabled: boolean; current: () => boolean; onChange: (draft: AnnouncementDraft) => void }) {
  const { t } = useTranslation()
  const parsed = draft.destination === 'InternalLink' ? /^\/restaurants\/([1-9]\d*)(#restaurant-reviews)?$/.exec(draft.targetPath ?? '') : null
  const match = parsed && Number.isSafeInteger(Number(parsed[1])) ? parsed : null
  const [replace, setReplace] = useState(false), [restaurant, setRestaurant] = useState<number | null>(match ? Number(match[1]) : null)
  const [valid, setValid] = useState(false), [kind, setKind] = useState('')
  const destinations = (Object.keys(destinationRoles) as Destination[]).filter(value => value !== 'InternalLink')
  const known = draft.targetPath ? destinations.find(value => announcementTarget(value, destinationRoles[value][0], null) === draft.targetPath) : undefined
  const legacy = draft.destination !== 'InternalLink' || Boolean(draft.targetPath && !match && !known)
  const existingPath = announcementTarget(draft.destination, draft.roleIds[0], null, draft.targetPath)
  function update(id: number | null, section: string) {
    setRestaurant(id)
    onChange({ ...draft, destination: 'InternalLink', targetPath: id ? `/restaurants/${id}${section === 'reviews' ? '#restaurant-reviews' : ''}` : '' })
  }
  return <div className="announcement-link-builder">
    {legacy && !replace ? <div className="announcement-link-existing"><p>{t('ui.announcementEditor.existingLink')}</p><code>{existingPath || draft.targetPath || draft.destination}</code><Button type="button" variant="secondary" disabled={disabled} onClick={() => setReplace(true)}>{t('ui.announcementEditor.replaceLink')}</Button></div> : <>
      <SelectField label={t('ui.announcementEditor.linkDestination')} aria-label={t('ui.announcementEditor.linkDestination')} value={known || (match ? 'restaurant' : kind)} disabled={disabled} onChange={event => {
        const value = event.target.value; setKind(value)
        if (value === 'restaurant') update(null, 'profile')
        else if (destinations.some(destination => destination === value)) onChange({ ...draft, destination: 'InternalLink', targetPath: announcementTarget(value as Destination, draft.roleIds[0], null) })
      }}><option value="" disabled>{t('ui.announcementEditor.linkRequired')}</option><option value="restaurant">{t('ui.announcementEditor.profile')}</option>{destinations.map(value => <option value={value} key={value} disabled={!draft.roleIds.length || !draft.roleIds.every(role => (destinationRoles[value] as readonly number[]).includes(role))}>{t(`ui.announcements.destination.${value}`)}</option>)}</SelectField>
      {match || kind === 'restaurant' ? <>
        <AnnouncementRestaurantField value={restaurant} disabled={disabled} current={current} onValidityChange={setValid} onChange={id => update(id, match?.[2] ? 'reviews' : 'profile')} />
        <SelectField label={t('ui.announcementEditor.linkSection')} aria-label={t('ui.announcementEditor.linkSection')} value={match?.[2] ? 'reviews' : 'profile'} disabled={disabled || !restaurant || !valid} onChange={event => update(restaurant, event.target.value)}><option value="profile">{t('ui.announcementEditor.profile')}</option><option value="reviews">{t('ui.announcementEditor.reviews')}</option></SelectField>
      </> : null}
    </>}
    <p className="announcement-link-note">{t('ui.announcements.linkPermissions')}</p>
  </div>
}
