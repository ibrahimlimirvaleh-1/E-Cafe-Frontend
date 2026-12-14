import type { Restaurant } from '../../entities/types'

export type CatalogRestaurant = Restaurant & { depositAmount: number; depositDate: string }
