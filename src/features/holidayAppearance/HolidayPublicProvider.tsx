import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { holidayApi } from './holidayApi'
import { acceptHolidayConfig, holidayCacheRemaining, readHolidayCache, unavailableHoliday } from './publicHolidayCache'
import { holidayChannel } from './holidayRefresh'
import type { PublicHolidayConfig } from './PublicHolidayConfig'

const context = createContext<PublicHolidayConfig>(unavailableHoliday)
export function usePublicHoliday() { return useContext(context) }
export function HolidayPublicProvider({ active, children }: { active: boolean; children: ReactNode }) {
  const [value, setValue] = useState(readHolidayCache)
  useEffect(() => {
    if (!active) return
    let alive = true, lastAttempt = 0, lastHint = 0, dirty = false
    let request: AbortController | null = null
    let expiry = 0
    function update(config = readHolidayCache()) {
      setValue(config); window.clearTimeout(expiry)
      const remaining = holidayCacheRemaining()
      if (remaining) expiry = window.setTimeout(() => { if (alive) setValue(readHolidayCache()) }, remaining + 1)
    }
    async function refresh(force = false) {
      if (!alive || document.hidden || request || !force && Date.now() - lastAttempt < 60_000) return
      const controller = new AbortController(); request = controller; lastAttempt = Date.now(); dirty = false
      const timeout = window.setTimeout(() => controller.abort(), 5000)
      try {
        const result = await holidayApi.public(controller.signal)
        if (alive && !controller.signal.aborted) update(acceptHolidayConfig(result))
      } catch { if (alive) update() }
      finally { window.clearTimeout(timeout); if (request === controller) request = null; if (alive && dirty && !document.hidden) void refresh(true) }
    }
    const focus = () => void refresh(dirty)
    const visibility = () => { if (document.hidden) { if (request) dirty = true; request?.abort(); request = null } else void refresh(dirty) }
    const timer = window.setInterval(() => { update(); void refresh() }, 60_000)
    let channel: BroadcastChannel | null = null
    try {
      channel = new BroadcastChannel(holidayChannel)
      channel.onmessage = event => {
        const revision = event.data?.revision
        if (!Number.isInteger(revision) || revision < 0 || revision > 2147483647 || revision <= (readHolidayCache().revision ?? -1) || Date.now() - lastHint < 1000) return
        lastHint = Date.now(); dirty = true; void refresh(true)
      }
    } catch { /* Polling/focus remain available without BroadcastChannel. */ }
    update(); void refresh(true)
    window.addEventListener('focus', focus); document.addEventListener('visibilitychange', visibility)
    return () => { alive = false; request?.abort(); window.clearInterval(timer); window.clearTimeout(expiry); window.removeEventListener('focus', focus); document.removeEventListener('visibilitychange', visibility); channel?.close() }
  }, [active])
  return <context.Provider value={active ? value : unavailableHoliday}>{children}</context.Provider>
}
