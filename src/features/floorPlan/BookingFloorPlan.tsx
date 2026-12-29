import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TableAvailabilityResponse } from '../../shared/api/ecafeApi'
import { useAsyncData } from '../../shared/hooks/useAsyncData'
import { isAvailabilityBookable } from '../menu/reservationAvailability'
import { FloorPlanEntry } from './FloorPlanEntry'
import { fetchFloorPlanImage, floorPlanId, readPublicFloorPlan } from './floorPlanApi'
import type { BookingFloorPlanProps } from './BookingFloorPlanProps'
import type { FloorPlanBookingTable } from './FloorPlanBookingTable'

export function BookingFloorPlan({ restaurantId, restaurantName, dateTime, peopleCount, availability, unavailableTableIds, recheck, select, panoramaTarget }: BookingFloorPlanProps) {
  const { t } = useTranslation()
  const id = Number(restaurantId)
  const { data: plan } = useAsyncData(signal => readPublicFloorPlan(id, signal), null, [id], floorPlanId(id) && String(id) === restaurantId)
  const [latest, setLatest] = useState<{ base: typeof availability; value: TableAvailabilityResponse } | null>(null)
  const [invalidatedImage, setInvalidatedImage] = useState('')
  const fallback = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => { if (invalidatedImage) fallback.current?.focus({ preventScroll: true }) }, [invalidatedImage])
  if (!plan) return null
  if (plan.imageUrl === invalidatedImage) return <p role="status" ref={fallback} tabIndex={-1}>{t('ui.floorPlan.loadFailed')}</p>
  const current = latest && latest.base === availability ? latest.value : availability
  const byId = new Map(current?.tables.map(table => [table.id, table]))
  const tables = new Map<string, FloorPlanBookingTable>()
  const points = plan.points.map(point => {
    const tableId = String(point.tableId)
    const table = byId.get(tableId)
    const capacity = table?.capacity ?? point.capacity
    tables.set(tableId, {
      id: tableId,
      name: table?.name || t('ui.tablePanorama.tableNumber', { number: point.tableNo }),
      number: String(point.tableNo),
      capacity,
      status: !current ? 'unknown' : capacity < peopleCount ? 'tooSmall'
        : table?.status === 'Available' && !unavailableTableIds.has(tableId) && isAvailabilityBookable(current)
          ? 'available' : 'unavailable',
    })
    return { tableId, x: point.x, y: point.y }
  })

  return <FloorPlanEntry target={{
    key: plan.imageUrl,
    context: restaurantName,
    dateTime,
    guests: t('ui.floorPlan.guests', { count: peopleCount }),
    tables,
    points,
    resolvePanorama: table => panoramaTarget(table.id, restaurantName, table.name),
    load: signal => fetchFloorPlanImage(plan, signal),
    select: async (tableId, signal) => {
      const [floor, next] = await Promise.all([
        readPublicFloorPlan(id, signal),
        recheck(signal),
      ])
      signal.throwIfAborted()
      if (floor?.imageUrl !== plan.imageUrl || !floor.points.some(point => String(point.tableId) === tableId)) {
        setInvalidatedImage(plan.imageUrl)
        return false
      }
      setLatest({ base: availability, value: next })
      const matched = next.tables.some(table => table.id === tableId && table.status === 'Available' && table.capacity >= peopleCount)
      return matched && isAvailabilityBookable(next) && next.depositAmount !== undefined && select(tableId, next)
    },
  }} />
}
