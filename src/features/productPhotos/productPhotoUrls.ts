import type { MenuItem } from '../../entities/types'

// Decorative metadata only: accepted names, quantities and prices never enter this map.
export function productPhotoUrls(items: MenuItem[], restaurantId: number): Readonly<Record<number, string>> {
  const result: Record<number, string> = {}
  for (const item of items) {
    if (item.restaurantId !== String(restaurantId) || !/^[1-9]\d*$/.test(item.id) || !Number.isSafeInteger(Number(item.id)) || !item.image) continue
    try {
      const url = new URL(item.image, window.location.origin)
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) continue
      result[Number(item.id)] = url.href
    } catch { /* Invalid/missing images keep the neutral placeholder. */ }
  }
  return result
}
