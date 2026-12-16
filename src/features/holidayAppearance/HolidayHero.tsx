import { ArrowDown, Leaf, Pause, Play, Sparkles } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { holidayPresets } from './holidayPresets'
import type { HolidayKey } from './HolidayKey'
import { useHolidayMotion } from './useHolidayMotion'
import './holiday-appearance.css'

export function HolidayHero({ holidayKey, preview = false, onFailure }: { holidayKey: HolidayKey; preview?: boolean; onFailure?: () => void }) {
  const { t } = useTranslation(), motion = useHolidayMotion()
  const preset = holidayPresets[holidayKey]
  const [failed, setFailed] = useState<string | null>(null)
  const image = `/holiday-themes/${preset.family}.jpg`
  if (failed === image) return <p role="status">{t('ui.holiday.imageFailed')}</p>
  const particles = motion.reduced ? 0 : motion.mobile ? 4 : preset.effect === 'tricolor' ? 6 : 8
  const heading = t(`ui.holiday.heading.${holidayKey}`)
  return <div className="holiday-stage"><section className={`holiday-hero${preview ? ' holiday-preview' : ''}`} data-holiday={holidayKey} data-effect={preset.effect} data-running={motion.running} data-reduced={motion.reduced} aria-label={t(`ui.holiday.name.${holidayKey}`)}>
    <div className="holiday-visual" aria-hidden="true">
      <img src={image} alt="" decoding="async" width="1000" height="563" onError={() => { setFailed(image); onFailure?.() }} />
      <div className="holiday-effects">
        {Array.from({ length: particles }, (_, i) => <span key={i} className="holiday-particle holiday-moving" style={{ '--x': `${4 + (i * 43 % 92)}%`, '--duration': `${14 + i % 7}s`, '--delay': `${-i * 2.1}s`, '--drift': `${(i % 2 ? -1 : 1) * (12 + i * 3)}px`, '--size': `${preset.effect === 'leaves' || preset.effect === 'petals' ? 9 : 2 + i % 3}px` } as CSSProperties}>{preset.effect === 'leaves' ? <Leaf aria-hidden="true" size={10} /> : null}</span>)}
        {holidayKey === 'newyear' ? <div className="holiday-lights holiday-moving">{Array.from({ length: 7 }, (_, i) => <i key={i} style={{ left: `${7 + i * 14}%`, top: `${12 + Math.sin(i / 6 * Math.PI) * 17}px` }} />)}</div> : <div className="holiday-warmth holiday-moving" />}
      </div>
    </div>
    <div className="holiday-copy">
      <span className="holiday-eyebrow"><Sparkles size={15} aria-hidden="true" />{t(`ui.holiday.name.${holidayKey}`)}</span>
      {preview ? <h2>{heading}</h2> : <h1>{heading}</h1>}
      <p>{t('ui.holiday.publicDescription')}</p>
      {!preview ? <a className="holiday-cta" href="#catalog-results">{t('ui.holiday.browse')}<ArrowDown size={17} aria-hidden="true" /></a> : null}
      <div className="holiday-motion-control">
        {motion.reduced ? <span>{t('ui.holiday.reducedMotion')}</span> : <button type="button" onClick={motion.toggle} aria-pressed={motion.paused}>{motion.paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}{t(motion.paused ? 'ui.holiday.resume' : 'ui.holiday.pause')}</button>}
      </div>
    </div>
  </section></div>
}
