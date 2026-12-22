import type { PanoramaTable } from './PanoramaTable'
import type { PanoramaUploadPolicy } from './PanoramaUploadPolicy'
export type PanoramaContext = { restaurantId: number; restaurantName: string; enabled: boolean; settingVersion: number; canManage: boolean; uploadPolicy: PanoramaUploadPolicy | null; tables: PanoramaTable[] }
