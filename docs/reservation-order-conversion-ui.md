# Stage C: accepted reservation selection to order

Human approval was verified directly in ECAFE UX UI messages01a2647a-be9d-75d2-ac03-69a6cf51903a (design) and01a2647f-a137-7870-a39e-8c06efa4cc4d (implementation),2026-12-11. Approved prototype: C:/Users/mirvaleh.ibrahimli/Documents/Codex/2026-12-01/ecafe-ux-ui/outputs/ecafe-order-conversion-c-v1/index.html and handoff.txt. No Trello number is invented.

Checkout: C:/Users/mirvaleh.ibrahimli/.codex/worktrees/reservation-order-conversion/E-Cafe-Frontend. Branch feat/reservation-order-conversion-ui, origin/dev base3aaeabb (A/B merged). Main Desktop and A/B worktrees are preserved.

## Boundaries

- Only the live assigned waiter can convert exact current accepted B terms for the matching arrived/seated reservation and open table session. Customer/manager/owner reads are server-authorized and read-only. Kitchen gets no conversion UI/financial data.
- Immutable included name/quantity/price/note only; no edits, additions, replacements, payment/refund changes or B impersonation.
- Reservation-level single conversion survives cancellation. UUID recovery is existing historical order recovery, not repricing or a new creation.
- Conversion and kitchen dispatch are distinct. Existing dispatch uses the same order ID and retains atomic all-or-nothing stock rules. Consumption only occurs in Preparing.
- No optimistic success, hidden receipt leakage, blind POST replay, production record creation, readiness bypass or D activation.
- No commit/push/merge/deploy. Backend and UX prototype files are not edited.

## Implemented V1 contract

The backend DTOs under Application/DTOs/Reservation/Conversion and ReservationOrderConversionRoutes.cs were read and matched to the frontend adapter. The existing httpClient supplies the `/api/v1` prefix.

- Assigned waiter GET/POST `/restaurants/{rid}/service/reservations/{reservationId}/order-conversion` and GET `/requests/{requestId}`.
- Customer GET `/reservations/{reservationId}/order-conversion`.
- Manager/owner GET `/restaurants/{rid}/reservations/{reservationId}/order-conversion`.
- Strict create body contains only UUID, expected session ID, selection revision, offer ID/revision and consent ID. It never includes product/quantity/note/price/actor/source fields.
- The separate send action uses the existing endpoint helper for `/restaurants/{rid}/table-sessions/{sid}/orders/{orderId}/send-to-kitchen`, without a new UUID or body. It does not implement new kitchen/stock/payment logic.

The waiter panel is integrated into the existing table-session orders workspace, above its ordinary order tools. It spans the workspace width with its own desktop summary. Customer and restaurant reservation detail have read-only panels, hidden when there are no accepted terms or existing conversion. Kitchen/admin get no C panel/request. No authz role-permission table is changed: the backend retains its live RecordReservationArrival and ManageOrders checks, while the UI uses the existing role/ManageOrders gate and server capabilities. Selected role, not a different JWT global role, drives the view.

## Safety and result semantics

The new C context is the conversion authority. B's legacy `canConvertToOrder=false` is not used to authorize C. A/B storage, offer and consent writes remain separate and unchanged.

The review is a frozen accepted snapshot. Refreshing changed consent disables its confirmation and warns instead of replacing it silently. Escape/back restores focus to the conversion button; successful/unknown results have controlled focus targets. There are no product/quantity/note editing controls or customer-consent checkboxes in C.

Unknown writes retain the original ID-only intent in a user/restaurant/reservation-scoped localStorage key. A Web Lock serializes same-browser writes. Recovery checks canonical UUID lookup and then reservation-level context: lookup404 alone cannot create success or a replacement request. Explicit retry uses the original UUID/body only after404 plus a valid context with no binding; lookup503 cannot trigger POST. A different canonical UUID or older accepted snapshot is reported as an existing restored result, not as conversion of newly displayed terms. Malformed receipts remain unknown and do not expose order IDs/history until a validated recovery result arrives.

Auth epoch, profile/scope revision keyed mounts, abort controllers and operation ownership prevent old login/profile/tenant completions from changing new UI or clearing another intent. Initial conversion and dispatch are also gated against the session ID of the currently displayed waiter workspace. Storage/lock failure prevents submission. No timer, automatic mutation retry, forced reload, new permission or readiness workaround is added.

The canonical accepted items/total are immutable historical data. The separate order tab shows current remaining/cancelled quantities and current line subtotal. A fully cancelled order can have current subtotal0 while accepted historical total remains29; this is not presented as a current bill or payment confirmation. Session/settlement data and authorized parent deposit metadata remain separate. Table-session closure is not added as an order-stage timeline step.

Dispatch requires the current server `canSendToKitchen` hint and matching waiter workspace. Shortage retains the original order and shows Ingredient/Required/Available/Unit feedback. Retry uses the same order ID. Uncertain send state is stored as that order ID, recovered on reload, and never creates a new order. Only backend dispatch reserves stock; Preparing consumption remains outside C.

## Acceptance tracking

- [x] C1 assigned matching live scope and authoritative capability; wrong displayed-session guard.
- [x] C2 exact immutable included B terms; plain escaped notes.
- [x] C3 atomic rejection/no A/B mutation (frontend verifies receipts; backend owns transaction/rollback).
- [x] C4 one binding across requests/tabs (real two-page storage propagation and canonical replay fixtures; backend owns uniqueness).
- [x] C5 historical/cancelled replay without repricing; current subtotal separate.
- [x] C6 confirmed receipt, unknown/404/503 recovery, auth/profile ABA and late-login guards.
- [x] C7 ordinary Created/Waiter order and no automatic send/stock.
- [x] C8 separate existing send; no partial dispatch claim.
- [x] C9 shortage preserves unsent order and same-ID retry; lost-send response recovery.
- [x] C10 no early consumption; no Preparing API call from C.
- [x] C11 nonempty free terms versus empty; no policy/financial mutation.
- [x] C12 customer/restaurant read-only; no admin/kitchen C access or financial data.
- [x] C13 AZ/EN/RU,320/390/1440 light/dark, keyboard focus/Escape, long product/note and error/recovery QA.
- [x] C14 automated synthetic/local tests and safe mock preview; no unavailable saved record requested from the user.

## Verification

Final frontend QA completed2026-12-13:

- TypeScript/Vite build PASS; `npm run lint` (repository TypeScript lint command) PASS. Existing SignalR PURE annotation and large-bundle warnings remain unchanged.
- C contract smoke276 assertions PASS: DTO identity/accepted terms, money/revisions, canonical different-UUID replay, cancelled history, free/empty sets, receipt validation, no-replay POST, routes, storage isolation and locale parity.
- C browser smoke299 assertions PASS,32 screenshots. Real app with all HTTP/WebSocket traffic intercepted by synthetic local fixtures. Includes true same-BrowserContext tabs, duplicate click, before/after-commit response loss, canonical lookup404 fallback, lookup503 no replay, receipt tampering without hidden success, stale consent, matching session, global/selected role differences,401/403/404/503, new login and profile ABA, separate send, whole-dispatch shortage, same-order retry, reload and no consumption calls.
- Existing B335, A274, #84 settings211, refund494, workspace orders393, stock108, partial cancellation127, auth37 and realtime18 contract assertions PASS. Together with C these are2273 contract/regression assertions.
- Existing B349, A246 and #84 settings283 browser assertions PASS (878). Their mock servers explicitly return404 for a not-yet-deployed C endpoint; assertions were not removed.
- Existing reservation arrival cutoff and closing-window browser smoke scripts PASS.
- i18n3056 matching nonempty AZ/EN/RU keys and placeholders PASS.
- Horizontal document/panel overflow assertions PASS for all C screenshots, including long unbroken names/notes. Desktop, mobile, dark/light, review, cancelled-current and long-note images were visually inspected against the approved prototype. Physical-device/screen-reader testing was not performed.
- Native loopback preview GET200 and actual Chrome render/total/review/Escape PASS, nonlocal requests blocked. A second temporary loopback mock server also passed create, separate dispatch, reload and no reconversion through real local HTTP; that owned temporary process was then stopped. This is synthetic preview QA, not live/backend E2E.
- `git diff --check` PASS, index empty; no commit/push/merge/deploy/live API/DB operations. Main Desktop remains clean at9c03336, A clean at673fde6 and B clean at5f9088b.

Backend reported201 focused tests PASS and33 real PostgreSQL A/B/#84/C tests PASS, including8 C tests for reservation uniqueness, rollback, stale terms, cancelled/closed-session replay and separate stock dispatch/preparation behavior. Its default-parallel broader run reported2473PASS/2FAIL/290SKIP: unchanged KitchenOrderProgress notification matching and TranslationSourceMatcher follow-up timing tests. Both passed separately; the implementation serial diagnostic subsequently completed2475PASS/0FAIL/290SKIP. The independent final Code Review results are recorded below. This report does not hide those failures, claim the broad backend run is all green, or replace that chat's final result.

## Translation handoff

New57 AZ/EN/RU keys: `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/reservation-order-conversion/E-Cafe-Frontend/docs/reservation-order-conversion-ui-messages.json`. Backend confirmed the57-key resource sync; no further new key was added.

Two existing keys changed text only in `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/reservation-order-conversion/E-Cafe-Frontend/docs/reservation-preselection-ui-messages.json`:

- `ui.preselection.notReady` now says full-flow verification in a separate test environment is incomplete.
- `ui.preselection.blocker.arrivalConsentAndOrderConversion` now says the full creation-to-settlement verification is incomplete.

The same exact strings are in each frontend catalog. Backend confirmed exact AZ/EN/RU parity for57 new keys and these two existing-copy deltas. They do not change #84 readiness/capabilities or blockers. A/B copy and behavior otherwise remain unchanged.

## Local preview and artifacts

Preview: http://127.0.0.1:5264/waiter/restaurants/1/sessions/55/orders . Start after building with `node scripts/order-conversion-preview.mjs --mock`. It binds only127.0.0.1, has no upstream/proxy/real secrets, and keeps synthetic reservation/consent/order state only in memory. No production record is required. State resets on server restart. Default preview demonstrates a shortage response; `--stock-ready` is a local test fixture flag only, not product UI or production readiness.

Screenshots: `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/reservation-order-conversion/E-Cafe-Frontend/dist/order-conversion/` (ignored build artifacts). Examples: `eligible-az-1440-light.png`, `eligible-ru-320-dark.png`, `review-ru.png`, `created-az.png`, `shortage.png`, `cancelled-current-mobile.png`, `long-ru-mobile.png`, plus `local-preview.png` from the separate native-preview check.

## Changed surfaces

- `src/features/orderConversion/`: presentation, strict contract/API adapter, ID-only intent/lock/recovery controller and named types.
- Customer/restaurant reservation detail and waiter table-session orders page: scoped panel integration only.
- AZ/EN/RU catalogs and handoffs:57 new keys plus the two truthful existing readiness-copy updates.
- CI contract step, new C contract/browser/preview scripts, three existing browser fixture404 additions and this task report.

D full creation-to-settlement/role/tenant/race/rollback E2E remains a separate stage. #84 Ready/canEnable/canCreateSelection stays false. No actual full-flow creation, production seed, cash/POS/#117, deposit/product prepayment/refund or new cancellation behavior is claimed by these mocked frontend tests.

## Code Review checkpoint (2026-12-13)

- C only was independently reviewed on the existing frozen feature branches. D activation/new creation/full-flow E2E is not part of this package. API routes, ID-only write body, accepted terms, role/tenant boundaries and existing send/stock behavior are retained.
- Fixed the frontend historical-context parser: conversion and context table-session IDs must match even when kitchen send is disabled. The new regression failed before the fix and passes afterward. Malformed replies cannot install an order result under a different/null context session.
- Scoped refactor: the C immutable ledger guard is separate from B offer history, with all four SaveChanges overloads protected. Eight tests cover modification/deletion across sync/async and bool/default overloads; these passed before and after refactoring. Existing B guard source is unchanged from the base. Frontend auth entry, presentation panel and panel props have separate files; existing RoleIds/orderStatusId constants and readable ownership/binding/create/send guards are reused.
- Source-built Release focus: 232 passed, 0 failed/skipped, including 40 C business/HTTP/localization/history cases. Fresh UTF-8 GUID PostgreSQL cluster on loopback/nondefault port: 33 passed, 0 failed/skipped (8 C + 25 A/B/#84). It was stopped and removed; no configured application database was used.
- Final complete serial backend run: 2483 passed, 0 failed, 290 skipped, 2773 total. No test exclusion or repository/CI parallelism change was made. Optional PG/Redis variables were unset for this full run; the 33 real PG tests above are separate evidence. The earlier implementation default-parallel run (2473 passed/2 failed/290 skipped) remains recorded; its unchanged KitchenOrderProgress notification-source and TranslationSourceMatcher follow-up timing failures are not hidden or declared fixed by this serial success.
- Final C frontend: 285 contract assertions, 304 mocked-browser checks and 32 screenshots passed after the last runtime refactor. A/B/#84 contracts: 274/335/211; browsers: 246/349/283; arrival-cutoff/closing-window and realtime browser smokes passed. Refund494/workspace393/stock108/item-cancel127/auth37 regressions passed. A first realtime attempt lacked PLAYWRIGHT_MODULE and did not start; rerunning with the installed bundled module passed without source/dependency changes.
- Release solution build: 0 warnings/errors. The offline pending-model guard passed in the full suite; model snapshot remains only98 additive lines. Frontend TypeScript/Vite build passed with the existing SignalR PURE and large-bundle warnings. i18n3056 keys/3 languages passed;57 C keys plus2 existing copy keys have177 exact backend/frontend/handoff values. Mobile/desktop, keyboard and cancelled/current-total screenshots were checked; physical screen-reader/device QA was not performed.
- Frontend HTTP/WS fixtures, service PostgreSQL tests and in-process HTTP tests are independent checks, not real combined browser/backend full-flow E2E. #84 Ready/canEnable/canCreateSelection remains false; no live seed, API/DB/order/stock/payment operation, migration, commit/push, merge or deploy was performed. Final reviewed file/hash manifest is maintained in the Code Review workspace pending separate human commit/push approval.
