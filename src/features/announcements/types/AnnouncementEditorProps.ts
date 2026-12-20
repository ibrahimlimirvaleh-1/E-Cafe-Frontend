import type { FormEvent } from 'react'
import type { AdminAnnouncement } from './AdminAnnouncement'
import type { AnnouncementCapabilities } from './AnnouncementCapabilities'
import type { AnnouncementDraft } from './AnnouncementDraft'

export type AnnouncementEditorProps = {
  draft: AnnouncementDraft
  existing?: AdminAnnouncement
  expiry: string
  language: 'az' | 'en' | 'ru'
  capabilities: AnnouncementCapabilities | null
  disabled: boolean
  busy: boolean
  uploading: boolean
  unconfirmed: boolean
  conflict: boolean
  pathError: boolean
  restaurantValid: boolean
  unsaved: boolean
  transitionBlocked: boolean
  editorKey: string
  current: () => boolean
  onDraftChange: (draft: AnnouncementDraft) => void
  onExpiryChange: (expiry: string) => void
  onLanguageChange: (language: 'az' | 'en' | 'ru') => void
  onRestaurantValidityChange: (valid: boolean) => void
  onSave: (event: FormEvent) => void
  onPublish: () => void
  onUploadBusyChange: (busy: boolean) => void
}
