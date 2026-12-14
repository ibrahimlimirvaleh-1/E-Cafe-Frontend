import type { ReactNode } from 'react'
import { ecafeApi } from '../../shared/api/ecafeApi'
import { useWorkspaceOrderRead } from '../workspaceOrders/useWorkspaceOrderRead'
import { ProductPhotoContext } from './ProductPhotoContext'
import { productPhotoUrls } from './productPhotoUrls'

export function ProductPhotosProvider({ restaurantId, children }: { restaurantId: number; children: ReactNode }) {
  const photos = useWorkspaceOrderRead(`product-photos:${restaurantId}`, Number.isSafeInteger(restaurantId) && restaurantId > 0, 0, async signal => {
    const menu = await ecafeApi.menu.publicMenuStrict(String(restaurantId), { signal, photosOnly: true })
    return productPhotoUrls(menu.items, restaurantId)
  })
  return <ProductPhotoContext.Provider value={photos.data || {}}>{children}</ProductPhotoContext.Provider>
}
