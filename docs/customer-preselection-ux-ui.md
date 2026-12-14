# Customer Preselection UX

## Scope

Customer presentation only. No business API, permissions, mutation payloads,
readiness, stock, order, payment or refund policy changed. Staff A/B/C views
continue to use their existing components.

- Compact reservation context; saved selection first before arrival.
- After arrival, current offer and explicit consent are primary. Original
  selection and history remain mounted in a secondary disclosure.
- Current consent requires the existing exact consent/offer checks. Historical
  receipts are secondary, never substituted for current validity.
- Empty included products get an empty status. Nonempty free offers remain
  confirmable. A reservation is not cancelled by removing all products.
- Product removal requires confirmation, keeps Escape/cancel focus, and shows
  feedback only after a verified server response. No undo/re-add was invented.
- One normal current-context GET refresh. Explicit quote regeneration is only
  offered where review is needed; unknown results retain request lookup and
  same-intent retry. No automatic POST or optimistic success.
- A verified conversion shows the real order link/status/current subtotal.
  Historical accepted totals remain separate from payment and table bills.
- Existing reservation actions, deposit handling and history remain available;
  reservation details stay open before arrival and for waiting reservations.

## Location And Preservation

- Branch: `feat/customer-preselection-ux-ui`.
- Base/HEAD: `5725a3272ee0e55ce4d0ac4c1c6fa11350274c76`.
- Checkout: `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/customer-preselection-ux/E-Cafe-Frontend`.
- Index empty; no commit, push, merge or deploy.
- Desktop checkout untouched and clean. The three existing button changes in
  `reservation-preselection-e2e` remain untouched and uncommitted there.
- No `.env`, credentials, generated screenshots, dist or dependencies belong
  to this task's source manifest. No backend/prototype files were edited.

## Localization

`docs/customer-preselection-ui-messages.json`: 38 new keys, exact AZ/EN/RU
values and placeholder parity. No existing shared keys changed. Backend
reported synchronization of these same 38 keys; no API change is required.

## Implementation verification before independent review

All browser requests use local synthetic HTTP/WS fixtures, never production.

| Check | Passed |
| --- | ---: |
| New customer presentation contracts | 268 |
| Setting contracts | 211 |
| Initial creation/recovery contracts | 189 |
| Saved selection contracts | 274 |
| Arrival offer/consent contracts | 335 |
| Conversion contracts | 285 |
| Auth refresh races | 37 |
| Realtime token contracts | 18 |
| Total contracts/auth | 1617 |
| Arrival offer/customer UX browser | 548 |
| Saved selection browser | 257 |
| Conversion/customer result browser | 418 |
| Initial creation browser | 204 |
| Setting browser | 283 |
| Menu/scope/visibility browser | 112 |
| Total browser checks | 1822 |

TypeScript/Vite build, repository lint (TypeScript), i18n verification (3132
matching AZ/EN/RU keys) and `git diff --check` pass. Existing SignalR PURE
annotation and large bundle warnings remain; no new build errors.

309 automated screenshots cover light/dark, AZ/EN/RU, 320/390/1440 viewports,
unchanged/increased/decreased/free prices, unavailable/excluded/empty sets,
before-arrival, current/historical consent, stale/unknown and converted/cancelled
orders. Screenshot and page/panel overflow checks are in the browser scripts.
Keyboard consent, explicit removal, Escape/focus restoration, duplicate clicks,
reload/two-tab recovery, rejected/malformed receipts, role scopes and stale login
responses remain covered. This is presentation regression testing, not a new
real-backend full E2E or bank/payment verification.

Screenshot directories under this checkout:

- `dist/arrival-offer/` (84)
- `dist/reservation-selection/` (40)
- `dist/order-conversion/` (68)
- `dist/reservation-creation/` (21)
- `dist/preselection/` (66)
- `dist/menu-preselection-visibility/` (30)

## Local Preview

`http://127.0.0.1:5281/confirmation?reservationId=208`

Loopback-only synthetic preview using `scripts/arrival-offer-preview.mjs --mock`.
It has no upstream API and cannot modify production. Root/page HTTP and rendered
customer content are checked separately. Use `PORT=5281` with the existing mock
preview script after building with a relative API base.

## Task File Manifest

27 source/test/catalog/documentation files after review:

```text
.github/workflows/ci.yml
docs/customer-preselection-ui-messages.json
docs/customer-preselection-ux-ui.md
scripts/arrival-offer-browser-smoke.mjs
scripts/arrival-offer-preview.mjs
scripts/customer-preselection-contract-smoke.mjs
scripts/order-conversion-browser-smoke.mjs
src/features/customerPreselection/CustomerOfferPanel.tsx
src/features/customerPreselection/CustomerOfferRows.tsx
src/features/customerPreselection/CustomerOrderResult.tsx
src/features/customerPreselection/CustomerReservationProducts.tsx
src/features/customerPreselection/CustomerProductsFlow.tsx
src/features/customerPreselection/customer-preselection.css
src/features/customerPreselection/customerOfferState.ts
src/features/customerPreselection/types/CustomerOfferPanelProps.ts
src/features/customerPreselection/types/CustomerOfferRowsProps.ts
src/features/customerPreselection/types/CustomerOfferStatus.ts
src/features/customerPreselection/types/CustomerOrderResultProps.ts
src/features/customerPreselection/types/CustomerReservationProductsProps.ts
src/features/customerPreselection/types/CustomerProductsFlowProps.ts
src/features/reservationSelection/ReservationSelectionPanel.tsx
src/features/reservationSelection/SelectionSummary.tsx
src/features/reservationSelection/types/SelectionSummaryProps.ts
src/pages/customer/ConfirmationPage.tsx
src/shared/i18n/catalog/az.json
src/shared/i18n/catalog/en.json
src/shared/i18n/catalog/ru.json
```

## Independent Code Review — 2026-12-14 (Asia/Baku)

No new blocking correctness, authorization or data-integrity defect was found. Actual customer/session scope, exact current offer-consent identity, unknown/recovery handling, read-only staff views, explicit removal, empty versus nonempty free offers, historical versus current totals, and truthful converted/cancelled order presentation were reviewed. No API payload, readiness, role, stock, payment, deposit or refund behavior was changed.

Scoped refactor separates CustomerReservationProducts (verified profile/session entry) from CustomerProductsFlow (existing A/B/C presentation coordination), with CustomerProductsFlowProps in its own named file. Original controller calls, keyed auth/session lifetime and refresh behavior remain identical. Eight additional negative/state contracts cover busy/error confirmation, missing offer/consent and mismatched offer/revision/quantity/note; the extracted flow also receives the existing six forbidden-operation checks. This brings customer contracts from268 to282, total contracts/auth from1617 to1631. No backend runtime refactor was needed for the embedded copy-only package.

Independent final-source verification:

- Backend localization:162 passed,0 failed,0 skipped; source-built Release test project and backend references passed. No full backend suite or PostgreSQL cluster was run for this copy-only change.
- Final TypeScript build/lint and Vite build passed; existing SignalR PURE annotation and chunk-size warnings remain. Build preserved ignored preview artifacts with emptyOutDir:false; no application configuration file was changed.
- Contracts/auth:1631 passed; i18n3132 matching keys per language;114 exact AZ/EN/RU values across frontend handoff/catalogs/backend resource.
- Final same-build mocked browser:548 arrival/customer consent +257 saved selection +418 conversion/customer result +204 initial creation +283 setting +112 menu/scope =1822 assertions,309 screenshots. Browser suites overlap contract scenarios and must not be summed as independent end-to-end cases.
- Accepted mobile dark, empty desktop and converted/cancelled customer screenshots were opened for visual inspection; keyboard/removal Escape/focus and overflow assertions are automated. Physical device and screen-reader testing was not performed.

All browser HTTP/WS is synthetic; these tests do not prove production authentication, real database concurrency, SignalR delivery, deployment or bank integration. Existing server authority, transaction/idempotency boundaries and explicit consent/conversion/send separation remain. The backend change publishes38 new UI keys only, with no data-writing flow to change. A/B/C business services were not modified.

The final exact package is27 frontend files plus3 backend files. Main Desktop frontend and the old D worktree's three unrelated local summary-button changes remain untouched. Backend AlertRelay/Properties contents were not read or modified. Review report and file/asset/log SHA256 manifest are in Code Review outputs/customer-preselection-ux-review.md and outputs/customer-preselection-ux-review-manifest.json. Nothing was staged, committed, pushed, merged or deployed; separate post-review human approval remains pending.
