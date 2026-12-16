import type { Campaign } from './Campaign'
import type { Language } from '../../shared/i18n/language'

export type CampaignPage = { items: Campaign[]; hasMore: boolean; nextBeforeId: number | null; limits?: { titleMaxLength: number; bodyMaxLength: number; translationLanguages: readonly Language[]; defaultLanguageCode: 'az' } }
