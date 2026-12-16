import { lazy, Suspense, useState, type ReactNode } from 'react'
import { usePublicHoliday } from './HolidayPublicProvider'
const Hero = lazy(() => import('./HolidayHero').then(module => ({ default: module.HolidayHero })))
export function HolidayCatalogHeader({ fallback }: { fallback: ReactNode }) {
  const config = usePublicHoliday()
  const [failedKey, setFailedKey] = useState<string | null>(null)
  if (!config.enabled || !config.presetKey || failedKey === config.presetKey) return fallback
  return <Suspense fallback={fallback}><Hero holidayKey={config.presetKey} onFailure={() => setFailedKey(config.presetKey)} /></Suspense>
}
