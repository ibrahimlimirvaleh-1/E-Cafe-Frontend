import { Table2 } from 'lucide-react'
import { SafeImage } from '../../shared/ui/SafeImage'
import { TablePanoramaEntry } from './TablePanoramaEntry'
import type { PanoramaViewTarget } from './types/PanoramaViewTarget'
import './table-panorama-viewer.css'

export function TablePanoramaPhoto({ src, name, target }: { src?: string; name: string; target: PanoramaViewTarget | null }) {
  if (!src && !target) return null
  return <div className="table-panorama-photo">{src ? <SafeImage src={src} alt={name} loading="lazy" /> : <Table2 size={38} strokeWidth={1.3} aria-hidden="true" />}<TablePanoramaEntry target={target} /></div>
}
