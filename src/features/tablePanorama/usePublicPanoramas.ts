import { useEffect, useRef, useState } from 'react'
import { panoramaApi } from './panoramaApi'
import { usePanoramaScope } from './usePanoramaScope'
import type { PanoramaItem } from './types/PanoramaItem'
import type { PanoramaViewTarget } from './types/PanoramaViewTarget'

export function usePublicPanoramas(restaurantId: string, enabled = true) {
  const scope = usePanoramaScope(/^[1-9]\d*$/.test(restaurantId) ? Number(restaurantId) : 0)
  const key = enabled ? scope?.key : undefined, live = useRef(key); live.current = key
  const [snapshot, setSnapshot] = useState<{ key: string; items: PanoramaItem[] } | null>(null)
  useEffect(() => {
    if (!scope || !enabled) return
    let controller: AbortController | null = null, active = true
    const refresh = () => {
      if (document.hidden || controller) return
      const request = new AbortController(); controller = request
      void panoramaApi.items(scope, request.signal).then(items => { if (active && scope.current() && !request.signal.aborted) setSnapshot({ key: scope.key, items }) }).catch(() => { if (active && scope.current() && !request.signal.aborted) setSnapshot(null) }).finally(() => { if (controller === request) controller = null })
    }
    const visibility = () => { if (document.hidden) { controller?.abort(); controller = null } else refresh() }
    refresh(); const timer = window.setInterval(refresh, 60_000)
    window.addEventListener('focus', refresh); document.addEventListener('visibilitychange', visibility)
    return () => { active = false; controller?.abort(); clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', visibility) }
  }, [key])
  return (tableId: string, restaurantName: string, tableName: string): PanoramaViewTarget | null => {
    const item = key && snapshot?.key === key ? snapshot.items.find(item => String(item.tableId) === tableId) : undefined
    if (!scope || !item) return null
    return { key: `${key}:${tableId}:${item.version}`, restaurantName, tableName, current: () => live.current === key && scope.current(), load: signal => panoramaApi.image(scope, item, signal) }
  }
}
