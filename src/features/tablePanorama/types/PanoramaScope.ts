export type PanoramaScope = { audience: 'admin' | 'manager' | 'public'; restaurantId: number; key: string; viewKey: string; current: () => boolean }
