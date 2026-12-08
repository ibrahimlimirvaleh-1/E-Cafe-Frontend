# Reservation Preselection Setting (#84)

- Primary branch `feat/reservation-preselection-local-ui`, review base `732651ef2803e0d1c87d53903e04c41efe404beb`.
- Primary checkout `C:/Users/mirvaleh.ibrahimli/Desktop/E-Cafe-Frontend`; the previous worktree is retained as backup.
- Approved design: `C:/Users/mirvaleh.ibrahimli/Documents/Codex/2026-12-01/ecafe-ux-ui/outputs/ecafe-preselection/index.html`; boundaries and approval in adjacent `handoff.txt`. Direct human approval was read in the UX/UI chat, user message `01a255e5-438a-7e91-a41e-6e21c0c5af41`.
- V1 manager GET/PUT `/restaurants/{id}/reservation-preselection`: actual manager3 + EditRestaurantInfo + verified selected own restaurant. PUT contains enabled/expectedVersion only; server version conflict 5140, readiness rejection 5138, disabled selection 5139. Public GET `/public/restaurants/{id}/reservation-preselection` returns effective availability, no-store.
- Ready/canEnable/canCreateSelection/existingSelectionSupported are false in this backend release. There is no stored preselection aggregate, revision/history or arrival-price-consent-order conversion API. No B–E CRUD/quote/consent/order endpoint is invented here. Full end-to-end readiness remains blocked.
- The legacy menu page currently displays quantities, notes and a 10% order estimate but reservation create does not persist any selected products. This task removes that misleading interaction while retaining actual public menu browsing. Reservation/deposit/limited-seating behavior remains independent; ordinary table ordering is unchanged.
- Existing reservation selections are not synthesized from orders. Closing the setting does not delete reservations or historical selections. No stock reservation/consumption, separate product payment or new refund/no-show policy is introduced.
- Prior quantity-fix worktree was clean at `20ec658`, previous worktrees and UX/UI/backend source remain unchanged. No commit/push/merge/deploy or production API/DB/auth/payment mutation.

## Implemented UI

- Manager entry on the restaurant detail page links to `/admin/restaurants/{id}/reservation-settings`. The route requires the actual selected Manager profile, EditRestaurantInfo and the selected own restaurant. A global Owner claim with an actual selected Manager profile remains supported; Owner/Admin profiles alone are not managers.
- The setting uses the server's persisted enabled/version and readiness/capability flags. Unknown/missing/malformed data never becomes an enabled control. Persisted-on/not-ready can still be turned off after explicit confirmation. Only the completed authoritative PUT response updates the displayed setting; no optimistic success or blind PUT retry.
- Closing explains preservation of earlier selections and reservations. Reduction-only copy is conditional on existingSelectionSupported. With the actual false capability there are no editing/history/arrival-quote/consent/conversion controls or fake saved selections.
- Auth epoch/profile scope, abort controllers, remount keys and synchronous pending ownership prevent stale GET/PUT completion after profile ABA or a new login from updating the current view. 401/403 deny the feature; network/503 does not manufacture logout or success. Version conflicts and uncertain writes require an explicit GET before another edit. There is no polling or page reload.
- Public menu uses `publicMenuStrict`, server prices and actual menu data, with no fake fallback. Quantity/note/cart controls and the unsupported 10% order estimate are removed. Even a future-ready metadata response cannot enable an absent frontend persistence adapter. A stale legacy URL is browsing only and cannot create selections/orders.
- Reservation steps are time/table/confirmation; the unsupported menu step and dialog CTA are removed. The ordinary reservation confirm button retains deposit recheck, limited-seating consent and the existing arrival/availability recheck. It sends no product data and never creates a kitchen order.
- Three-step mobile layout has no horizontal inner scrolling. The new setting/confirmation, readonly menu and ordinary reservation dialog were checked in light/dark across relevant desktop/mobile widths.

## Remaining Dependencies

- Not implemented or advertised as working: B2 new persisted product selection, C1/C2 existing-selection reduction/deletion, D1–D4 arrival/current-price/explicit-consent/order conversion, E1 historical selection storage.
- These require an actual reservation selection aggregate, revision/history, guarded customer CRUD, current-price/availability consent and order conversion. This build intentionally provides no replacement via legacy Order/cart fields.
- Backend readiness and the public effective flag are false. The prototype's ready/open mode is represented only by isolated browser fixtures for the setting UI, not by a production readiness flag or a working selection flow.

## Verification

- `node scripts/preselection-contract-smoke.mjs`: 211 checks passed (identity/schema/readiness/payload/no-replay/locale and no fake menu mutation).
- `node scripts/preselection-browser-smoke.mjs`: 283 checks, 66 screenshots, all HTTP/WS mocked. AZ/EN/RU; 320/390/1440 light/dark; unready/off/ready fixture; confirmation cancel/Escape/focus; manager/global-role mismatch, wrong role/restaurant; 401/403/409/503, malformed/404; uncertain PUT with GET-only reconciliation; profile ABA and late PUT after new login; readonly legacy menu; ordinary reservation creation and live availability recheck.
- Existing `reservation-arrival-cutoff-smoke.mjs` and `reservation-arrival-closing-window-smoke.mjs` passed. Refund contract 488, workspace contract 393, stock contract 108, item cancellation contract 127, auth-refresh races 37 and realtime-token contract 18 passed.
- TypeScript/Vite build passed. Existing SignalR PURE annotation and large-bundle warnings remain. `verify-i18n.mjs` passed: 2865 matching, nonempty AZ/EN/RU keys and placeholder parity.
- Handoff: `docs/reservation-preselection-ui-messages.json`, 51 new keys per language; the backend chat confirmed exact central-catalog parity. No further key was added afterwards.
- Screenshot directory: `C:/Users/mirvaleh.ibrahimli/Desktop/E-Cafe-Frontend/dist/preselection/`. Desktop AZ/light unready, mobile RU/dark close confirmation and mobile AZ/dark reservation confirmation were visually inspected. A physical screen reader was not exercised.
- Backend reports its focused 293 checks, including five isolated PostgreSQL tests, passed, with Release build 0 warnings/errors. No backend or UX/UI prototype file was changed here; combined live frontend/backend testing was not performed.

## Local Preview and Git

- Safe synthetic preview: `node scripts/preselection-preview.mjs --mock`, loopback only, default port 5260, no upstream proxy, restrictive CSP. It cannot call production or enable the incomplete flow.
- URL: `http://127.0.0.1:5260/admin/restaurants/1/reservation-settings`. Root HTTP 200 and real UI rendering were verified in local Chrome: checked=false, disabled=true, three visible blockers.
- Changed areas: preselection API/types/page/styles, manager detail entry and route, reservation dialog/stepper and readonly menu guard, endpoint definitions, 3 catalogs, CI contract step, 3 scoped test/preview scripts, 2 task docs. No environment file, build artifact or screenshot is staged.
- Index empty; no commit/push/merge/deploy. Prior worktrees and unrelated source changes remain preserved.

## Independent review — 2026-12-09

- Fixed a pre-existing omission in the touched reservation-controller mapping: `ExpectedDepositAmount` now reaches the command/service, retaining the server deposit-change guard. The regression fails before the fix for a non-null quote; both null and quoted cases pass afterward.
- Tightened response/request version validation to positive safe integers. Version zero is rejected before a PUT; the new parser regression failed before the fix. This preserves the server contract, whose first version is 1.
- Moved the two changed menu components' named props to their own files under `src/features/menu/types/`; component runtime behavior is unchanged.
- Backend review: 93 source-built focused tests passed, including five real tests on an own disposable loopback PostgreSQL cluster; another 122 related regressions passed. Both runs had zero fail/skip. Release solution build had zero warnings/errors. The first PostgreSQL launcher attempt had five connection failures after its Windows process-tree wait issue; the launcher was corrected, the complete run passed, and both own cluster directories were removed. No user database was migrated.
- Frontend review: 211 preselection contracts, 283 browser checks/66 screenshots, arrival-cutoff and closing-window smokes, 488 refund, 393 workspace, 108 stock, 127 cancellation, 37 auth-race and 18 realtime contracts passed. TypeScript/Vite and 2865-key i18n checks passed; existing build warnings remain. All browser HTTP/WS is mocked.
- Exact backend/frontend/handoff parity: 51 preselection keys per AZ/EN/RU language. Reviewed desktop AZ/light unready, mobile RU/dark confirmation and mobile AZ/dark ordinary reservation confirmation. The ready/open screenshot is a test fixture, not production readiness.
- Remote dev has advanced beyond the review bases; no merge, rebase, reset or stash was performed. Combined real frontend/backend HTTP integration and physical screen-reader testing were not performed. Readiness remains false; full selection/history/arrival-consent-conversion is outside this package.
- Changes remain uncommitted; final reviewed hashes and file list are maintained in the Code Review chat's manifest. Separate human commit/push approval is still required.