import type { CampaignTranslation } from './CampaignTranslation'

export type CampaignDraft = { title: string; description: string; translations?: CampaignTranslation[]; imageFile: File | null; imageUrl: string | null; removeImage: boolean }
