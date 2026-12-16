import type { CampaignTranslation } from './CampaignTranslation'

export type Campaign = {
  id: number; restaurantId: number; title: string; body: string; imageUrl: string | null; publishedAt: string | null
  imageFileId?: number | null; isPublished?: boolean; version?: number; createdAt?: string; updatedAt?: string | null
  translations?: CampaignTranslation[]
}
