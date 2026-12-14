# Stage D: complete reservation preselection flow

Human authorization verified in ECAFE Backend message01a270a5-3097-7582-8957-9c63b757bae2: continue D, preserve previous changes, integrate frontend and test the full flow; no commit/push. Existing approved #84/A/B/C designs remain the UX authority. No new Trello number or design direction is invented.

Checkout C:/Users/mirvaleh.ibrahimli/.codex/worktrees/reservation-preselection-e2e/E-Cafe-Frontend; branch feat/reservation-preselection-e2e-ui, origin/dev base9cda43f (C merged in PR236). Main Desktop and A/B/C worktrees were clean and are preserved. No backend or UX prototype files are edited here.

## Initial audit

1. TableSelectionPage currently creates a reservation immediately after the table/deposit dialog. The shared creation request omits preselectionItems/preselectionRequestId and maps no verified creation receipt.
2. MenuSelectionPage is read-only. Its booking query cannot save a product set, so an apparent restored unsaved cart would not satisfy atomic persistence.
3. A selection parsers/types hard-require canCreateSelection=false, and edit-mode draft validation rejects IDs outside the saved baseline. The UI has no new-item editor.
4. Public/manager capability parsing already accepts a truthful ready=true response, but optional step/controls are not connected to it. No client readiness override is needed or allowed.
5. Existing A/B/C browser tests mock HTTP/WS. They are regression evidence, not real backend/database E2E. A disposable real-service HTTP host is required before any completed-D claim.

## Existing contract, not new endpoints

POST /api/v1/restaurants/{rid}/reservations optionally carries preselectionItems[{itemId,quantity,note}] and preselectionRequestId UUID. Nonempty products require the UUID. Body also retains the existing table/time/people/deposit/limited-seating fields. The same UUID+normalized body replays the same own reservation; changed body409. Unknown creation uses GET /restaurants/{rid}/reservations/preselection-requests/{UUID}, then authorized reservation and saved selection reads. A lookup404 is not success and permits only explicit original-body retry. Product-saved success requires matching creation markers and a verified persisted snapshot.

Public server capability alone controls the optional product step. Off/failed/missing/stale metadata must not silently enable it. Default restaurant setting remains false. A/B/C authorization/history/payment/stock rules stay in place. Readiness is not considered verified until the combined disposable real-backend browser test and required regressions have passed.

## Current work

- [x] Source/upstream/rules audit and separate clean worktree.
- [x] Initial creation and capability gaps identified.
- [x] Atomic initial selection request/receipt/recovery adapter.
- [x] Optional approved product step and saved-selection edit capabilities.
- [x] Off/stale/unknown/duplicate/auth/tenant guards and AZ/EN/RU.
- [x] Mocked contract/browser regression coverage.
- [x] Combined real HTTP/services/disposable database browser E2E.
- [x] Frozen final build/regression results and safe preview.
- [x] Independent Code Review and its final-source combined rerun (coordinated by Backend chat).

Test-only bridge requirements and runner entry point are in reservation-preselection-e2e-bridge.md. No production seed/bypass, real production mutation, cash/POS/#117, commit/push/merge/deploy.

## Implemented boundaries

The optional menu step is controlled only by the live public capability. A read-only menu remains available when off/unready/error. Ordinary booking uses the existing adapter without a selection UUID. An unresolved product intent cannot be bypassed by returning to ordinary booking for the same user/table/time/people scope.

Only a UUID pointer is shared in localStorage. The original request/draft is sessionStorage-scoped by user/session/restaurant/table/time/people; no credential is persisted. Web Locks coalesce creation across tabs. Unknown outcomes retain identity/body, lookup404 alone is not success, and a lookup503 does not authorize retry. A successful marker must match the expected restaurant/request, followed by a persisted A snapshot verification. New login/unmount/epoch aborts cannot navigate or clear another account's intent.

Saved selection edits use server mode/canCreateSelection. New menu IDs are allowed only in editable enabled scope. Off remains reduce-only with retained notes fixed and excluded items removable only. Conflict comparison preserves newly added draft rows; explicit restart archives their raw IDs/counts/notes rather than pretending they were saved server snapshots. Restaurant/staff views remain read-only.

## Evidence before final review

- Contract checks: 187 new initial-creation + 211 setting + 274 A + 335 B + 285 C = 1292 passed.
- Mock browser snapshot: 103 D + 283 setting + 251 A + 349 B + 304 C = 1290 checks, 190 screenshots. Later added draft-conflict/ordinary-intent tests require the final rerun below.
- i18n: 3094 nonempty matching AZ/EN/RU keys/placeholder parity passed. Handoff contains 38 new keys and 3 existing A/B/C footer corrections, exact backend synchronization confirmed.
- Real browser/backend/disposable PostgreSQL: 2 passed/0 failed/0 skipped in work/preselection-d-browser-final/preselection-d.trx. Initial UI save, B consent, C conversion and separate send use the real host; kitchen/settlement/completion use real HTTP. Backend asserts one reservation/order/conversion, settled bill, IsTest payments, one stock consumption and closed session.
- This run found an actual B receipt timestamp mismatch (100ns tracked value versus PostgreSQL microseconds). Backend normalized it and added a deterministic PostgreSQL parity test; no frontend receipt guard was relaxed.
- Test-only auth/bootstrap/facade and synthetic SignalR are disclosed in the bridge document. This is not production login/MVC/SignalR/full gateway E2E, nor an approval to deploy or enable any live restaurant.

## Source groups

New feature src/features/reservationCreation (request/scope/receipt/menu types, strict contracts/API, intent/recovery hook, product picker/page/CSS); existing menu/stepper/table page integration; saved-selection parser/draft/panel/recovery support; three locale catalogs and four handoffs; CI creation-contract step; creation contract/browser/real-E2E/mock-preview scripts; existing setting/A browser regressions. No package, lockfile, environment, backend or UX prototype source changed.

Branch feat/reservation-preselection-e2e-ui; HEAD/base 9cda43f5405ba0ed7cfa4320a611a261c6dbdbb8, upstream origin/dev. Feature remains uncommitted. Main Desktop and previous A/B/C worktrees are outside this patch. Review must use the frozen exact task-file manifest and keep unrelated work untouched.

## Frozen frontend result (2026-12-14, Asia/Baku)

Production source is FROZEN for review. Final build: dist/assets/index-B4qLo10M.js and index-CoKoh0wm.css. TypeScript/Vite and npm run lint pass. Vite retains the existing large-chunk and SignalR PURE-comment warnings; no new build errors. Final i18n verification: 3094 keys, matching placeholders and plural forms. git diff --check passes, index empty; no commits/pushes.

Final same-build mock browser runs: D105/18 screenshots, A257/40, setting283/66, B349/34, C304/32: 1298 checks passed, 190 screenshots. The additional cases cover a new-item draft preserved through an off-state conflict and ordinary-booking bypass of an unresolved initial intent. Snapshots cover AZ/EN/RU, 320/390/1440 widths and light/dark. Mobile four-step labels wrap; desktop/mobile snapshots were opened and visually inspected.

Final contract/auth runs: 1292 setting/A/B/C/creation checks, 108 stock reservation contracts, 18 realtime-token contracts, 58 MFA contracts, 37 deterministic HTTP refresh/auth races: 1513 checks passed. These are assertions, not 1513 independent real-backend test scenarios. The real combined backend/browser proof remains separately identified above and must be rerun by review against the frozen final asset hashes.

Safe preview: scripts/reservation-creation-preview.mjs --mock on http://127.0.0.1:5265. GET / returned200 and actual product-page browser rendering passed. This preview is entirely synthetic, stores only in-process demo data, has no upstream API and is not the disposable-database E2E host. Example: /restaurants/1/menu?tableId=7&peopleCount=2&reservedAt=2026-12-15T18%3A00%3A00%2B04%3A00 . Start process owned by this task; no other local server was stopped.

Screenshots: dist/reservation-creation/draft-az-1440-light.png, draft-ru-320-dark.png; remaining setting/A/B/C screenshots are under dist/preselection, dist/reservation-selection, dist/arrival-offer and dist/order-conversion. Real E2E proof/response diagnostics, when run, are under dist/preselection-real-e2e. Build artifacts, screenshots, synthetic response data and node_modules are ignored and not part of the patch.

The generated dist/preselection-final-manifest.json lists every modified/untracked task source/doc/test file with SHA256, HEAD/base and final built-asset hashes. The Backend chat coordinates Code Review; do not edit the same production files concurrently. Review findings and final exact-source combined rerun are still pending, so this report is not a reviewed/approved release claim.

## Independent Code Review — 2026-12-14 (Asia/Baku)

Four scoped defects were reproduced and fixed: selected staff profiles could enter the own-customer selection API; fractional-cent snapshot values passed response validation; successful UUID lookup followed by snapshot404 incorrectly offered a creation retry; ordinary and product creation used opposite account/schedule lock order. The last issue reproduced PostgreSQL40P01. Both creation paths now take the existing customer lock before the restaurant schedule lock, without changing existing customer checks or ordinary empty-request validity. Successful lookup preserves the applied intent until its snapshot can be verified. Strict money parsing reuses the existing money validator and retains normal floating-point representation tolerance.

Backend helper types now each occupy their own named file. Frontend route/auth gating and the booking workspace/props are separated; server-authoritative capabilities, original request identity, two-tab locking, notes and auth/scope/late-response guards remain. The local PG runner accepts an explicit PostgresBin directory while preserving prior positional parameters and ownership-safe cleanup.

Final-source results: Release solution build0warnings/0errors; native full serial suite 2490passed/0failed/301skipped (2791total); isolated real PostgreSQL 46passed/0failed/1skipped; separate final frontend+real-service HTTP+fresh PG browser and timestamp proof2passed/0failed/0skipped. The PG batch skips the optional browser case because it is executed separately with its explicit browser runner. Native optional database/Redis/browser dependencies remain skipped; serial results do not prove default parallel CI stability.

Final frontend:189 initial-creation +274A +211setting +335B +285C =1294 contract assertions; stock108/realtime-token18/MFA58/auth-race37 bring the contract total to1515. Mock browser114D +257A +283setting +349B +304C =1307 assertions/190screenshots. TypeScript and Vite pass with existing SignalR PURE and large-chunk warnings; i18n3094 keys per language,123 exact D/backend/handoff values. Active build assets: index-Bu_sX84e.js and index-CoKoh0wm.css. A preview-held ignored log prevented Vite's directory cleanup; the final build preserved ignored dist content using emptyOutDir:false and the current index/bundle was tested. No application configuration workaround was introduced.

Expected pre-fix regressions were red (profile4fail; deadlock1fail; fractional money and snapshot404 browser assertions failed before their respective fixes). One initial combined attempt used Node20 and failed resolving bundled Playwright before business execution; the final bundled Node24 run passed. A failed test-patch anchor caused one no-matching-test invocation; it is not counted as test evidence. Interrupted implementation runs without completed TRX are not counted. Older counts/assets above are implementation history, superseded by this final review.

The combined host remains test-only Kestrel/fixture-principal transport, not production Program/MVC/JWT middleware. Browser login/profile/localization/bootstrap and SignalR are synthetic; business operations, repositories, transactions, stock and Simulation settlement are real within the owned loopback GUID database. Initial selection, B consent, C conversion and separate send use the browser; arrival/seating/kitchen/serve/settlement/completion use real HTTP. No real bank, production auth/deployment/SignalR/Redis, physical device or screen-reader claim. Combined cross-repository browser coverage is an explicit local check, not an automatic CI release gate. Restaurant Enabled remains false by default, with no automatic enable or data migration.

Authoritative review report and exact SHA256 manifest are under the Code Review workspace outputs/preselection-d-review.md and outputs/preselection-d-review-manifest.json. No staging, commit, push, merge, deploy or live mutation was performed; separate human approval remains required.
