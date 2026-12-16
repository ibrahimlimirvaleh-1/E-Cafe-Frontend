import type { CampaignTranslation } from './CampaignTranslation'

export type CampaignRequest = { requestId: string; title: string; body: string; imageFileId: number | null; translations?: CampaignTranslation[] | null }
