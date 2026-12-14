import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
const { build } = createRequire(import.meta.url)('esbuild')
let checks = 0
const check = (a, b) => { assert.deepEqual(a, b); checks++ }
const bundle = await build({ stdin: { contents: `export * from './src/features/customerPreselection/customerOfferState'`, resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', plugins: [{ name: 'local-i18n', setup(b) { b.onResolve({ filter: /\/i18n$/ }, () => ({ path: 'i18n', namespace: 'fixture' })); b.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export const i18n={t:key=>key}' })) } }] })
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'))
const line = { itemId: 1, name: 'Free item', currentName: 'Free item', quantity: 1, note: null, initialUnitPrice: 0, currentUnitPrice: 0, availability: 'available', excludedByCustomer: false, included: true, lineAmount: 0 }
const offer = { id: 1, revision: 1, selectionRevision: 1, createdAt: '2026-12-14T10:00:00Z', termsCurrent: true, items: [line], total: 0, initialIncludedTotal: 0, priceDifference: 0 }
const context = { reservationId: 208, restaurantId: 1, selectionRevision: 1, arrivalConfirmed: true, available: true, canRequestQuote: true, canConsent: true, canConvertToOrder: false, unavailableReasonCode: null, offer, consent: null, consentCurrent: false }
check(api.customerOfferStatus(context, 'ready', false, ''), 'awaiting')
check(api.customerOfferStatus({ ...context, offer: { ...offer, items: [] } }, 'ready', false, ''), 'empty')
check(api.customerOfferStatus({ ...context, offer: { ...offer, items: [{ ...line, included: false, excludedByCustomer: true, lineAmount: null }] } }, 'ready', false, ''), 'empty')
check(api.customerOfferStatus(context, 'unknown', false, ''), 'unknown')
check(api.customerOfferStatus(context, 'unknown', true, ''), 'saving')
check(api.customerOfferStatus(context, 'ready', false, 'Failed'), 'failed')
check(api.customerOfferStatus(context, 'stale', false, 'Changed'), 'changed')
check(api.customerOfferStatus(context, 'comparison', false, ''), 'changed')
check(api.customerOfferStatus({ ...context, available: false }, 'ready', false, ''), 'inactive')
check(api.customerOfferStatus({ ...context, arrivalConfirmed: false }, 'ready', false, ''), 'beforeArrival')
check(api.customerOfferStatus({ ...context, offer: null }, 'ready', false, ''), 'offerNeeded')
const consent = { id: 1, requestId: '77f570e0-2fae-4cc2-8a13-975dc3851e17', offerId: 1, offerRevision: 1, selectionRevision: 1, acceptedAt: '2026-12-14T10:01:00Z', actorUserId: 42, total: 0, items: [{ itemId: 1, name: 'Free item', quantity: 1, note: null, unitPrice: 0, lineAmount: 0 }] }
const accepted = { ...context, canConsent: false, consent, consentCurrent: true }
check(api.customerConsentIsCurrent(accepted), true)
check(api.customerOfferStatus(accepted, 'ready', false, ''), 'confirmed')
for (const patch of [{ consentCurrent: false }, { available: false }, { offer: { ...offer, termsCurrent: false } }, { consent: { ...consent, offerRevision: 2 } }, { consent: { ...consent, total: 1 } }]) check(api.customerConsentIsCurrent({ ...accepted, ...patch }), false)
for (const phase of ['unknown', 'stale', 'comparison']) check(api.customerOfferStatus(accepted, phase, false, '') === 'confirmed', false)
check(api.customerOfferStatus(accepted, 'ready', true, ''), 'saving')
check(api.customerOfferStatus(accepted, 'ready', false, 'LoadFailed'), 'failed')
for (const patch of [
  { consent: null }, { offer: null },
  { consent: { ...consent, offerId: 2 } },
  { consent: { ...consent, selectionRevision: 2 } },
  { consent: { ...consent, items: [{ ...consent.items[0], quantity: 2 }] } },
  { consent: { ...consent, items: [{ ...consent.items[0], note: 'changed' }] } },
]) check(api.customerConsentIsCurrent({ ...accepted, ...patch }), false)
const messages = JSON.parse(fs.readFileSync('docs/customer-preselection-ui-messages.json'))
check(Object.keys(messages).length, 38)
for (const language of ['az', 'en', 'ru']) {
  const catalog = JSON.parse(fs.readFileSync(`src/shared/i18n/catalog/${language}.json`))
  for (const [key, value] of Object.entries(messages)) {
    check(catalog[key], value[language])
    check((value[language].match(/{{\w+}}/g) || []).sort(), (value.az.match(/{{\w+}}/g) || []).sort())
  }
}
for (const file of ['CustomerOfferPanel.tsx', 'CustomerReservationProducts.tsx', 'CustomerOrderResult.tsx', 'CustomerProductsFlow.tsx']) {
  const source = fs.readFileSync('src/features/customerPreselection/' + file, 'utf8')
  for (const forbidden of ['dangerouslySetInnerHTML', 'window.location.reload', 'setInterval', 'httpClient', 'sendToKitchen', 'payments.']) check(source.includes(forbidden), false)
}
console.log(`PASS ${checks} customer preselection contract checks`)
