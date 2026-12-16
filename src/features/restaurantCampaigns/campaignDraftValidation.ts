import type { CampaignDraft } from './CampaignDraft'
import type { CampaignFormRules } from './CampaignFormRules'

export function validateCampaignDraft(draft: CampaignDraft, rules: CampaignFormRules): 'title' | 'description' | 'image' | null {
  if (!draft.title.trim() || draft.title.trim().length > rules.titleMaxLength) return 'title'
  if (!draft.description.trim() || draft.description.trim().length > rules.descriptionMaxLength) return 'description'
  if (draft.imageFile && (draft.imageFile.size > rules.imageMaxBytes || !rules.imageMimeTypes.includes(draft.imageFile.type))) return 'image'
  return null
}
