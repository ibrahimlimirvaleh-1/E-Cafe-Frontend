import type { Language } from '../../shared/i18n/language'

export type CampaignDraftIssue = { language: Language | null; field: 'title' | 'description' | 'image' }
