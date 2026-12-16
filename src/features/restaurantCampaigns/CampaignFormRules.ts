import type { Language } from '../../shared/i18n/language'

export type CampaignFormRules = { titleMaxLength: number; descriptionMaxLength: number; translationLanguages: readonly Language[]; imageMaxBytes: number; imageMimeTypes: readonly string[] }
