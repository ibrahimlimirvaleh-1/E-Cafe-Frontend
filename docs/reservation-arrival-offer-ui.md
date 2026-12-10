# Stage B: arrival offer and explicit customer consent

Human approval: ECAFE UX UI, message 01a25c8f-1179-72b1-a487-d121e263381a, 2026-12-10. Approved design and B1-B13 acceptance criteria: outputs/ecafe-arrival-offer-b-v1/index.html and handoff.txt in the UX workspace. This task has no invented Trello number.

Branch feat/reservation-arrival-offer-ui, origin/dev base d92c16e (A merged in PR234). Checkout C:/Users/mirvaleh.ibrahimli/.codex/worktrees/reservation-arrival-offer/E-Cafe-Frontend. Previous A checkout673fde6 and main Desktop checkout9c03336 were clean and are preserved.

## Boundaries

- B is only available after factual arrival has been verified by the backend.
- Initial selection/history/notes stay read-only. B exclusions do not edit A, add products, increase quantities, replace products or change notes.
- Only the owning customer explicitly consents to the exact final server offer, including unchanged prices. An unchecked checkbox is required on every fresh review.
- Restaurant staff can only read, using the new server-authorized B read contract. Existing A permissions are not broadened to waiter profiles.
- Missing/removed/excluded products stay visible, excluded from the accepted items/total. An empty offer cannot be accepted and does not cancel the reservation.
- Quote staleness, saved-receipt validity, immutable accepted terms and uncertain-request recovery are distinct states. No optimistic success or blind mutation retries.
- Deposit is separate. No stock/order/payment/refund mutation, no new timeout or price-increase limit.
- C order conversion and D activation remain separate. #84 readiness/activation guard stays false.
- No commit/push/merge/deploy or live API/DB mutation. Backend and UX files are not edited here.

## Implemented contract

The stable backend V1 contract is connected through `arrivalOfferApi.ts`, using the existing `/api/v1` httpClient prefix. Customer context, quote, consent, request lookup and paginated consent history have dedicated strict DTO parsers. Restaurant reads use the selected restaurant route. Waiter reads use only the assigned-session service route; no waiter history or A selection request is added.

The customer reservation detail, restaurant reservation detail and existing selected waiter arrival detail render the new panel. No new page or general staff permission was introduced. Zero-revision/no-selection contexts and missing endpoints are safely hidden. Staff 403 responses hide the waiter panel. Other denied or failed reads have explicit safe states.

Initial/current prices, per-product notes, unavailable/removed/excluded states, immutable accepted terms and current validity are distinct. Inclusion count, not a positive total, determines whether the offer is empty: included free products can be explicitly accepted. A zero net price difference does not incorrectly imply every product price is unchanged.

Quote and consent have separate UUID receipts. Unknown results preserve the same intent; lookups do not mutate, and explicit retry after lookup404 uses the original body and UUID. A Web Lock plus a non-secret localStorage pointer serializes same-scope tabs. The exact local review is session-scoped, not broadcast. Auth epoch, profile revision, session identity, abort and operation-owner checks prevent late work affecting another login/profile. No localized text is used for authorization or status decisions. Rejected/conflicting writes cannot become a false success by recovering another body.

Quote rechecks invalidate the prior consent even when values are unchanged. Comparison preserves the previous view until the customer explicitly reviews the updated offer. Consent receipts validate the owning actor and exact accepted lines/price/name/quantity/revision. Applied receipt data is never replaced by a newer current context. Every new review begins unchecked.

## Acceptance

- [x] B1 arrival/lifecycle/scope guard.
- [x] B2 separate original/current data and readonly escaped notes.
- [x] B3 explicit consent for equal/increased/decreased/free prices.
- [x] B4 owning customer only; no staff/anonymous bypass.
- [x] B5 unavailable/removed/empty behavior.
- [x] B6 cumulative exclusions recheck total and reset consent without A mutation.
- [x] B7 exact terms binding and explicit stale-offer review.
- [x] B8 pending/unknown/reload/real two-tab/auth-race recovery.
- [x] B9 authoritative immutable accepted snapshot, not an order.
- [x] B10 read-only restaurant/waiter status and permission boundaries.
- [x] B11 deposit and existing policy separation; waiter does not invent a deposit amount.
- [x] B12 no C/D actions or activation.
- [x] B13 AZ/EN/RU, native keyboard checkbox, 320/390/1440 light/dark QA.

## Implementation checks before independent review (2026-12-10)

- `npm run build`: TypeScript and Vite PASS. Existing SignalR PURE-annotation and large-bundle warnings remain; no dependency changes.
- `npm run lint`: PASS (the repository lint command is TypeScript build).
- Arrival offer contract smoke: 320 assertions PASS.
- Arrival offer browser smoke: 301 assertions PASS, 34 screenshots. Entire app uses synthetic mocked HTTP/WebSocket traffic, including true same-BrowserContext two-page storage propagation, receipt recovery before/after commit, reload,401/403/404/503, storage failure, profile ABA and late old-login completion.
- Existing A selection: 274 contract assertions and246 browser assertions PASS;40 screenshots. Existing #84 settings:211 contract assertions and283 browser assertions PASS;66 screenshots. Their fixtures explicitly model a pre-B server404, verifying mixed-rollout compatibility instead of returning malformed successful B data.
- Existing arrival-cutoff and closing-window browser smoke scripts PASS.
- Existing refund494, workspace orders393, stock108, item cancellation127, auth37 and realtime18 contract assertions PASS.
- i18n:2999 matching nonempty AZ/EN/RU keys and placeholders PASS.
- Global and new-panel horizontal overflow assertions PASS across all screenshot sizes. Desktop/mobile, dark/light, accepted, comparison and waiter read-only images were visually inspected. Physical screen-reader/device testing was not performed.
- `git diff --check` PASS, index empty. Only this task's source/types/styles, integration imports/render sites, CI contract step, tests, translations and docs changed. Main Desktop and previous A worktrees remain clean. No commit/push/merge/deploy, prototype edits, backend edits or live mutation.

Backend reported Release0 warnings/errors,49 focused B tests and24 real PostgreSQL A/#84/B tests PASS. Its wider suite reported2430PASS/1FAIL/281SKIP: the unrelated unchanged PKCS compatibility test expects10.0.15 while installed runtime is10.0.16. The full backend suite is therefore not described as entirely green.

## Local preview and artifacts

Run `node scripts/arrival-offer-preview.mjs --mock` after building. It binds only127.0.0.1, has no upstream/proxy, and supports only an in-memory synthetic reservation/quote/consent workflow. State survives browser reload but resets when the preview server restarts. The fixture is not a readiness flag, production data or an end-to-end rollout. All real C/D actions remain absent.

Preview: http://127.0.0.1:5263/confirmation?reservationId=208 . Root GET200 and actual Chrome render/unchecked consent/29.00total were verified. All nonlocal requests were blocked in render QA; existing Google font imports are also blocked by the preview CSP.

Worktree: `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/reservation-arrival-offer/E-Cafe-Frontend`.

Screenshot folder: `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/reservation-arrival-offer/E-Cafe-Frontend/dist/arrival-offer/` (ignored build artifacts). Examples: `offer-az-1440-light.png`, `offer-ru-320-dark.png`, `accepted-az-1440-light.png`, `stale-mobile.png`, `readonly-role-4.png`.

New handoff: `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/reservation-arrival-offer/E-Cafe-Frontend/docs/reservation-arrival-offer-ui-messages.json`:71 UI keys per language, exact backend parity confirmed. Two existing #84 readiness messages and the A future-stage footer were updated truthfully in their existing handoffs; no readiness behavior changed.

## Remaining dependencies

C must implement real idempotent order conversion and normal waiter/kitchen/stock/billing integration with fresh-term revalidation. D must verify the full end-to-end flow before #84 activation can be enabled. This task does not open new preselection creation/cart, create an order, allocate stock, charge product amounts or promise a frozen initial price. Current validation is a gated B storage/consent contract and mocked-browser integration, not a live full-flow E2E claim.

## Independent two-repository review (2026-12-10)

- Separated primitive value validation (arrivalOfferValues.ts), offer/context contracts, and operation receipt validation (arrivalOfferReceiptContracts.ts). No API payload or business model change.
- Current consent requires factual arrival, an available lifecycle, exact current A revision/terms and matching accepted lines. Customer reads, quote recovery and consent history validate the owning actor; authorized staff reads do not incorrectly compare their own actor to the customer.
- A receipt cannot release an unresolved intent when its applied offer is missing/inconsistent in the current ledger, or when same-revision consent copies differ. A newer current offer/consent remains valid alongside an older applied receipt. Money accepts decimal minor units and floating-point representation noise, without rounding malformed fractional cents into valid data. notOnSale names/prices are null.
- Reproduced desktop heading overflow, widened quantity/initial-price columns and added translated text-bound checks for every screenshot. Existing responsive layouts and design tokens remain.
- Final B validation: 335 contract checks and 349 browser assertions, 34 screenshots. Malformed immediate/lookup receipts preserve unknown state; subsequent valid lookup uses the same operation without another POST. Header bounds, zero-net price deltas, unchanged/free prices, explicit unchecked consent, roles/tabs/auth recovery and note escaping pass.
- Existing A 274 contract/246 browser (40 screenshots), #84 211 contract/283 browser (66 screenshots), arrival-cutoff/closing-window browser, refund494/workspace393/stock108/cancellation127/auth37/realtime18 contracts pass. Final TS/Vite build and lint pass; existing PURE/chunk warnings remain. i18n2999 keys/language and all555 B/A/#84 handoff values match backend exactly.
- Backend final focus 116 pass/0 fail/skip (57 B); isolated PG 25 pass/0 fail/skip; full suite 2438 pass/1 fail/282 skip. The unchanged PKCS exact-version assertion remains a local runtime mismatch. An intermediate audit-overload regression was corrected and its ordering tests passed in the final run.
- Scope: 47 frontend files and 50 backend files, exact hash manifest in the Code Review workspace. No stage/commit/push. Main Desktop and prior A worktrees remain clean; UX files and protected backend Properties content were not touched.
- UI HTTP/WS is mocked; backend services use owned isolated PG and TestServer uses mocked services. Physical screen-reader and combined real browser/backend full-flow E2E are not claimed. C/D and activation/new-selection creation remain closed.
