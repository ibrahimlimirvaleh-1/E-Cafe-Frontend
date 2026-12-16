import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Language } from '../../shared/i18n/language'
import '../../shared/ui/content-translation-tabs.css'

export function CampaignLanguageTabs({ language, languages, disabled, onChange, children }: { language: Language; languages: readonly Language[]; disabled: boolean; onChange: (language: Language) => void; children: ReactNode }) {
  const { t } = useTranslation(), id = useId()
  return <div className="content-translation-editor campaign-language-editor">
    <div className="content-translation-tabs" role="tablist" aria-label={t('ui.content.languages')}>
      {languages.map((value, index) => <button key={value} type="button" role="tab" id={`${id}-${value}`} aria-selected={language === value} aria-controls={`${id}-panel`} tabIndex={language === value ? 0 : -1} disabled={disabled} className={language === value ? 'active' : ''} onClick={() => onChange(value)} onKeyDown={event => {
        let next: Language | undefined
        if (event.key === 'ArrowRight') next = languages[(index + 1) % languages.length]
        if (event.key === 'ArrowLeft') next = languages[(index + languages.length - 1) % languages.length]
        if (event.key === 'Home') next = 'az'
        if (event.key === 'End') next = 'ru'
        if (!next) return
        event.preventDefault(); onChange(next)
        document.getElementById(`${id}-${next}`)?.focus()
      }}>{value.toUpperCase()}</button>)}
    </div>
    <div className="content-translation-panel" role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${language}`}>{children}</div>
  </div>
}
