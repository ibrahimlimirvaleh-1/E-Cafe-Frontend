import { useContext, useState } from 'react'
import { Utensils } from 'lucide-react'
import { SafeImage } from '../../shared/ui/SafeImage'
import { ProductPhotoContext } from './ProductPhotoContext'
import './product-photo.css'

export function ProductPhoto({ itemId }: { itemId: number }) {
  const photos = useContext(ProductPhotoContext), src = photos[itemId]
  const [failed, setFailed] = useState<string>()
  return <span className="preselection-product-photo" aria-hidden="true">{src && failed !== src ? <SafeImage src={src} alt="" width={56} height={56} loading="lazy" onError={() => setFailed(src)} data-product-photo /> : <Utensils size={20} />}</span>
}
