import type { CampaignDraft } from './CampaignDraft'
import type { CampaignFormRules } from './CampaignFormRules'
import type { CampaignDraftIssue } from './CampaignDraftIssue'
import { validCampaignTranslationText } from './campaignTranslations'

export function validateCampaignDraft(draft: CampaignDraft, rules: CampaignFormRules): CampaignDraftIssue | null {
  if (!draft.title.trim() || draft.title.trim().length > rules.titleMaxLength) return { language: 'az', field: 'title' }
  if (!draft.description.trim() || draft.description.trim().length > rules.descriptionMaxLength) return { language: 'az', field: 'description' }
  for (const language of ['en', 'ru'] as const) {
    const row = draft.translations?.find(row => row.languageCode === language)
    if (!validCampaignTranslationText(row?.title, 'title', rules.titleMaxLength)) return { language, field: 'title' }
    if (!validCampaignTranslationText(row?.body, 'body', rules.descriptionMaxLength)) return { language, field: 'description' }
  }
  if (draft.imageFile && (draft.imageFile.size > rules.imageMaxBytes || !rules.imageMimeTypes.includes(draft.imageFile.type))) return { language: null, field: 'image' }
  return null
}
