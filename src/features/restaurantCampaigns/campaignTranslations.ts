import type { Language } from '../../shared/i18n/language'
import type { CampaignTranslation } from './CampaignTranslation'

export function validCampaignTranslationText(value: unknown, field: 'title' | 'body', max: number) {
  if (value === undefined || value === null) return true
  if (typeof value !== 'string') return false
  const text = value.trim()
  return text.length <= max && !(field === 'title' ? /[\u0000-\u001f\u007f-\u009f]/ : /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/).test(text)
}

export function normalizeCampaignTranslations(value: unknown): CampaignTranslation[] | undefined {
  if (value === undefined || value === null) return undefined
  if (!Array.isArray(value) || value.length > 2) throw Error('Invalid campaign translations')
  const seen = new Set<string>(), result: CampaignTranslation[] = []
  for (const row of value) {
    if (!row || typeof row !== 'object' || Array.isArray(row) || !['en', 'ru'].includes(row.languageCode) || seen.has(row.languageCode)) throw Error('Invalid campaign translation language')
    seen.add(row.languageCode)
    const text = (field: 'title' | 'body', max: number) => {
      if (!validCampaignTranslationText(row[field], field, max)) throw Error('Invalid campaign translation text')
      const value = typeof row[field] === 'string' ? row[field].trim() : ''
      return value || null
    }
    const title = text('title', 120), body = text('body', 600)
    if (title || body) result.push({ languageCode: row.languageCode, title, body })
  }
  return result.sort((a, b) => a.languageCode.localeCompare(b.languageCode))
}

export function campaignPreviewText(title: string, body: string, translations: CampaignTranslation[] | undefined, language: Language) {
  const row = translations?.find(row => row.languageCode === language)
  return { title: row?.title?.trim() || title.trim(), description: row?.body?.trim() || body.trim() }
}
