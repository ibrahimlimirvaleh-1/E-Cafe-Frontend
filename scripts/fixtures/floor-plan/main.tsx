import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'
import { FloorPlanEntry } from '../../../src/features/floorPlan/FloorPlanEntry'
import { FloorPlanMarkerEditor } from '../../../src/features/floorPlan/FloorPlanMarkerEditor'
import type { FloorPlanBookingTable } from '../../../src/features/floorPlan/FloorPlanBookingTable'
import type { FloorPlanPoint } from '../../../src/features/floorPlan/FloorPlanPoint'
import az from '../../../src/shared/i18n/catalog/az.json'
import en from '../../../src/shared/i18n/catalog/en.json'
import ru from '../../../src/shared/i18n/catalog/ru.json'
import '../../../src/styles/tokens.css'
import '../../../src/styles/globals.css'
import '../../../src/styles/dark-theme.css'

const query = new URLSearchParams(location.search)
const language = query.get('language') ?? 'az'
document.documentElement.lang = language
document.documentElement.dataset.theme = query.get('theme') ?? 'light'
const counts = { loads: 0, selections: 0, aborts: 0 }
Object.assign(window, { floorPlanFixture: counts })
const tables = new Map<string, FloorPlanBookingTable>([
  ['1', { id: '1', name: 'Masa 01', number: '01', capacity: 6, status: 'available' }],
  ['2', { id: '2', name: 'Masa 02', number: '02', capacity: 4, status: 'unavailable' }],
  ['3', { id: '3', name: 'Masa 03', number: '03', capacity: 2, status: 'tooSmall' }],
])
const markers = [{ tableId: '1', x: .22, y: .42 }, { tableId: '2', x: .51, y: .63 }, { tableId: '3', x: .8, y: .36 }]

async function load(signal: AbortSignal) {
  counts.loads++
  if (query.has('slow')) await new Promise(resolve => setTimeout(resolve, 400))
  if (signal.aborted) { counts.aborts++; throw signal.reason }
  if (query.has('fail') && counts.loads === 1) throw new Error('Synthetic media failure')
  const image = document.createElement('canvas')
  image.width = 700
  image.height = 360
  const ctx = image.getContext('2d')!
  ctx.fillStyle = '#f4f0dc'; ctx.fillRect(0, 0, 700, 360)
  ctx.lineWidth = 4; ctx.strokeStyle = '#666655'; ctx.strokeRect(15, 15, 670, 330)
  ctx.fillStyle = '#d6ddbe'
  for (const { x, y } of markers) {
    ctx.beginPath(); ctx.roundRect(x * 700 - 64, y * 360 - 45, 128, 90, 12); ctx.fill()
  }
  return new Promise<Blob>((resolve, reject) => image.toBlob(blob => blob ? resolve(blob) : reject(new Error('Fixture image failed'))))
}

function Fixture() {
  const [points, setPoints] = useState<FloorPlanPoint[]>(markers)
  const [enabled, setEnabled] = useState(true)
  return <main className="page">
    <h1>Test restoranı</h1>
    <p>9 yanvar · 19:00 · 4 nəfər</p>
    {query.has('editor') ? <FloorPlanMarkerEditor load={load} points={points} onChange={setPoints}
      tables={Array.from(tables.values(), table => ({ id: table.id, label: table.name, number: table.number }))} /> :
      <FloorPlanEntry target={enabled ? { key: 'fixture', load, points, tables, context: 'Test restoranı · 9 yanvar · 19:00 · 4 nəfər',
        select: async () => { counts.selections++; return false } } : null} />}
    <button className="ui-button ui-button-secondary" type="button" onClick={() => setEnabled(value => !value)}>Scope test</button>
  </main>
}

void i18next.use(initReactI18next).init({ lng: language, fallbackLng: 'az', keySeparator: false, interpolation: { escapeValue: false }, resources: {
  az: { translation: az }, en: { translation: en }, ru: { translation: ru },
} }).then(() => createRoot(document.getElementById('root')!).render(<Fixture />))
