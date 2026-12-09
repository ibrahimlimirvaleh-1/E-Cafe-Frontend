# Reservation selection storage and management: Stage A

## Approval and scope

- Human approval in ECAFE UX UI: 2026-12-09, message 01a25b09-9e44-7400-b41d-645e0e17d777. The approved prototype and A1-A11 acceptance criteria are in outputs/ecafe-reservation-selection-v1/index.html and handoff.txt in the UX workspace.
- Branch feat/reservation-selection-storage-ui, refreshed origin/dev base 54ee778429980da7971fb823acac3d7fac538301.
- Separate checkout: C:/Users/mirvaleh.ibrahimli/.codex/worktrees/reservation-selection-storage/E-Cafe-Frontend. The main Desktop checkout and previous worktrees are not modified.
- No invented Trello number. No commit/push/merge/deploy, production API/DB/auth/payment/refund/stock mutation, or backend/prototype edits.

## Acceptance checklist

- A1 is gated, not advertised as an enabled create UX: the current server rejects nonempty creation while readiness is false. The ordinary reservation form continues to send no product selection and never claims saved products. Atomic reservation/selection creation and its recovery lookup are server contracts tested by the backend; this frontend does not add an unreachable create adapter or reintroduce the old unsaved cart.
- [x] A2: server name/price/quantity/note snapshots round-trip to customer and restaurant.
- [x] A3: draft does not update saved revision before a validated success response.
- [x] A4: customer ownership, restaurant scope and read-only staff boundaries.
- [x] A5: closed setting permits only reduction/removal against the latest saved baseline; notes remain unchanged.
- [x] A6: stale revision preserves the draft, shows authoritative comparison, requires explicit restart.
- [x] A7: removed products remain visible and excluded from the calculable total until explicitly removed.
- [x] A8: read-only after arrival/cancellation/no-show; server rechecks on save.
- [x] A9: empty selection does not cancel the reservation or affect deposit/payment/stock/order.
- [x] A10: existing activation guard stays closed; no B/C conversion/consent controls.
- [x] A11: AZ/EN/RU, keyboard, 320/390/desktop light/dark and scope/race regression tests.

## Implemented contract and UI

Customer GET/PUT `/reservations/{id}/preselection`, GET `/history?pageIndex=1&pageSize=20` and GET `/requests/{requestId}` use the existing api/v1 httpClient base. Restaurant GET `/restaurants/{rid}/reservations/{id}/preselection` and `/history` have no write method. Server actual Manager3/Owner2 + ManageReservations + selected live assignment is authoritative; waiter/kitchen/admin profiles do not gain access to the new panel.

The current snapshot has server identity/revision, active/mode, maxNoteLength and capability flags. Revision zero is the supported empty/readOnly response for an existing reservation with no selection. Legacy/mixed-rollout 404 is hidden rather than shown as a fabricated selection. History has immutable name/unit-price/quantity/note snapshots, not current excluded/lineAmount fields. The parser keeps those contracts separate, rejects wrong identities, unsafe integer revisions, invalid totals/flags and malformed receipts, and accepts an applied receipt followed by a newer authoritative selection.

The panel is integrated as an unframed section below the existing customer and restaurant reservation details, preserving their payment/arrival/history behavior. The approved row/note/version/history and separate initial-price/deposit design is used; no unrelated page redesign is performed. Server `mode` is the edit authority. The `edit` mode is tested as a fixture, while the actual rollout supplies reduceOnly/readOnly only. New catalog additions and initial product-selection creation are intentionally not exposed. MaxNoteLength comes from the server (currently the existing 500-character order-note safety bound), and quantities use positive Int32, not an invented business maximum.

Mutation bodies contain only UUID, expectedRevision and full desired itemId/quantity/note lines. Notes are trimmed/null-normalized consistently with the server. An excluded line can be retained unchanged or explicitly removed, not reduced or edited. Server snapshot prices stay display-only. A current valid receipt is required for success; there is no optimistic saved revision, interval polling, automatic mutation retry or page reload.

Pending request identity is shared across tabs using a user/restaurant/reservation-scoped localStorage pointer. The exact canonical body is session-bound in sessionStorage, following the existing refund recovery pattern. Notes are never put in a URL or telemetry; access tokens remain only in the existing in-memory auth store. The Web Locks API serializes writes; unavailable storage/locks fail closed before sending a write. Reload recovers the same request; a 404 allows only the same stored UUID/body retry. A request-key conflict is not turned into success by looking up another original operation. No new UUID is generated while an unresolved pointer exists.

Auth epoch, profile revision, viewer/identity-keyed remount, abort controllers and per-operation ownership protect profile ABA, logout/new-login and late completions. A request from a previous scope cannot clear current recovery state or set success. Actual two-page same-context storage propagation is tested, not only synthetic StorageEvent dispatch. No customer note is rendered as HTML or translated as application text.

Conflicts retain the old draft and current server comparison. Restart is explicit; the previous draft's complete old line metadata is preserved read-only even when a later server version removed that product. Policy/lifecycle errors use a generic review heading and localized reason, not a false assertion that another device changed the selection. Keyboard editing uses stable keyed rows, Escape cancellation and focus return; no focus trap is introduced.

The existing #84 notReady copy was narrowed to the remaining arrival-consent/conversion dependency. It no longer falsely says selection storage/history are missing. The activation API/parser/guard remains unchanged.

Stage B (arrival price/availability consent), Stage C (idempotent real Order conversion) and Stage D (end-to-end activation) are separate dependencies and are not enabled by this stage.

## Implementation checks before independent review and preview

- Contract checks: 271 new selection checks; 211 existing #84 checks.
- Final browser run: 235 new selection checks and 40 screenshots, including active/inactive readOnly arriving during a write and language changes without reload; existing #84 browser suite 283 checks and 66 screenshots passed on the final build. Reservation arrival-cutoff and arrival closing-window browser smokes also passed. Screenshot layout assertions cover page and inner-section overflow.
- Existing contracts: manager refund 494, workspace orders 393, stock reservation 108, item cancellation 127, auth refresh 37, realtime token 18, all passed. Some initial invocations could not traverse the generated node_modules junction under the sandbox; the same commands passed with the appropriate local permission.
- TypeScript/Vite build passed. Existing SignalR PURE annotation and bundle-size warnings remain. `verify-i18n.mjs` passed with 2928 matching nonempty AZ/EN/RU keys and placeholder parity.
- Browser tests use only synthetic HTTP/WS. Initial unrelated late-arrival fixture data was corrected to its actual nullable/options contract; no unrelated production component was changed. The extended suite covers role/global-role mismatch, current-mode guards, errors, malformed identity, note escaping/limit, duplicate click, uncertain outcome and same-key reload retry, revision/key conflicts, real two-tab locking, profile ABA, late mutation after new login, and safe storage failure.
- Main Desktop checkout stayed clean on feat/reservation-preselection-local-ui at 9c03336; the prior #84 worktree's 22 task files still match the original preservation manifest SHA256 values. All unrelated worktrees remain untouched. This checkout has 35 task-related changed/new files, no new commits, no unpushed commits relative to its initial origin/dev base, and an empty index. No environment file, screenshot, build artifact or secret is staged.
- Handoff: `docs/reservation-selection-storage-ui-messages.json`, 63 new keys per language, and one updated existing `ui.preselection.notReady` key in the prior #84 handoff. Backend confirmed exact three-language parity.
- Safe preview: `node scripts/reservation-selection-preview.mjs --mock`, loopback port5262, no upstream, restrictive CSP. `http://127.0.0.1:5262/confirmation?reservationId=208` returned HTTP200 and rendered two synthetic saved lines. This is a seeded local UI preview, not a real backend reservation or an enabled creation flow. Preview state is process-local and resets on restart.
- Screenshots: `dist/reservation-selection/` and existing `dist/preselection/` under this worktree. These directories are ignored and not staged. Physical screen-reader testing and a combined live frontend/backend creation E2E were not performed; creation remains intentionally gated.

## Independent review, 2026-12-09

- Added one shared receipt invariant for immediate and recovered known writes: appliedRevision must equal expectedRevision + 1, while selection.revision may be newer. Invalid receipts preserve the unresolved intent and cannot display success or cause another PUT.
- Normalized named/numeric selection error codes. Both PreselectionRequestConflict and 5143 require explicit draft review; neither recovers another operation as a success. The current backend emits named codes; numeric handling preserves the common API client's compatibility.
- Final selection checks: 274 contract checks; 246 browser assertions and 40 screenshots against the current build. Recovery tests include invalid immediate and lookup receipts, followed by successful same-UUID lookup without another write. Existing preselection: 211 contracts and 283 browser assertions/66 screenshots. Arrival-cutoff and closing-window browser smokes passed.
- Other existing contracts passed: refund 494, workspace 393, stock 108, cancellation 127, auth races 37, realtime 18. TypeScript/Vite build passed with existing SignalR PURE and chunk-size warnings; i18n: 2928 matching keys across AZ/EN/RU. All 189 new translation values and three readiness-copy values match backend and handoffs exactly.
- UI/WS tests remain synthetic. Backend services were independently tested on owned isolated PostgreSQL; no combined real frontend/backend creation/arrival/conversion E2E or physical screen-reader test is claimed. Stages B/C/D and new-product creation remain disabled.
- Review scope remains this feature checkout's 35 files; the main Desktop frontend remains clean. No stage, commit or push was performed. Generated screenshots/dist and review work files are outside the commit package.
