# Manager Order Refund UI (#90)

## Workspace and Scope

- Branch: `feat/manager-order-refund-ui`, base `origin/dev` at `5fa54da`.
- Worktree: `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/manager-order-refund/E-Cafe-Frontend`.
- Approved design and business boundaries: `C:/Users/mirvaleh.ibrahimli/Documents/Codex/2026-12-01/ecafe-ux-ui/outputs/ecafe-manager-refund/{index.html,handoff.txt}`. Prototypes and backend source remain read-only in this chat.
- The base includes independent order service, table-session and settlement states. Preserve them; never infer table closure from the illustrative prototype's Closed order label.
- No commit, push, merge, deploy, production authentication or real payment/refund mutation is authorized here. Cash/POS/#117, unpaid-order exceptions, stock and cancellation are excluded.

## Implemented Flow

- The manager-only order-detail entry uses server capability. Actual selected role 3, ManagePayments, verified profile and current restaurant are required. Waiter ManagePayments does not grant this action; Owner/Admin/Kitchen/Customer cannot access it.
- The dedicated route is `/admin/orders/:orderId/refund?restaurantId=...`, with optional original `sourcePaymentId` and existing `refundId`. Invalid references fail closed. Previous refunds are linked by operation ID. Legacy/missing allocation is explicitly blocked, never inferred from current order lines.
- Selection, review and result use the approved visual hierarchy. A non-modal page keeps financial summary before final actions on mobile. Keyboard Escape returns review to editing; stage headings receive focus.
- Amounts in the view model are integer minor units. Authoritative quoted line amounts, overall limits, completed refunds and net totals must be supplied by the backend adapter. The view does not add Pending/Unknown/Failed amounts to completed totals or change the original payment.
- Simulation is visibly labelled as test-only. Pending/Unknown offers only reconciliation of the current operation; no new-refund action is present. No new account/card details are collected.

## Stable Backend Contract V1

- Base: `/restaurants/{restaurantId}/orders/{orderId}/refunds`, using the existing API base mechanism. GET context; POST `/quote`; POST base creates; GET `/{id}` or `/by-request/{requestId}` recovers; POST `/{id}/refresh` reconciles the same operation; POST `/{id}/simulate` is offered only for test operations and server simulation capability.
- Create payload is only requestId, sourcePaymentId, items (orderItemId/quantity), reason, managerNote, expectedAmount and quoteFingerprint. No actor, prices, payment method, card or account fields are sent. Mandatory reason/note limits are supplied by capability (currently 3..500).
- Source-payment summaries and operation summaries are authoritative. Monetary values are checked for finite, nonnegative two-decimal amounts and converted to integer minor units for display. Paid-line allocations and quote items are identity/quantity checked. Current menu prices are not used.
- Errors map symbolic enum names (5131..5137 also accepted), not localized messages. 400 validation, 403 authorization, 404 missing and 409 business conflicts do not become successful outcomes. Unsupported future modes/schema fail closed.
- The contract has no restaurant time zone. Operation timestamps are displayed explicitly in UTC; no restaurant zone is guessed. Existing order detail keeps its actual server time zone.

## Recovery and Session Safety

- A browser Web Lock serializes each user/restaurant/order/payment operation. Unsupported locking fails closed; duplicate clicks share a synchronous in-flight guard.
- Before create, a minimal shared localStorage pointer (UUID/payment/requested amount) is recorded. The identical request body is kept only in this tab's sessionStorage and session scope. No access/refresh tokens are persisted or broadcast. Keys are scoped by user, restaurant, order, payment; full body also by session ID.
- Ambiguous create first looks up the same UUID. A 404 permits an explicit identical-body retry only in the originating session with a saved body. A second tab uses the shared pointer to look up the operation, never inventing a replacement UUID. Reload only reconciles; it does not automatically POST.
- Confirmed business rejection plus missing operation clears the old intent, quote and consent before new review. A terminal server result remains authoritative even if local recovery cleanup fails.
- Finance POSTs disable generic 401 mutation replay. Abort checks, auth epoch/scope revision, selected role/restaurant, unmount guards and route keys reject stale results after logout/new login/profile ABA. There is no polling interval or page reload.
- Successful refund does not modify the original payment, order cancellation quantities, stock, service timeline, table-session state or the session settlement aggregate.

## Validation and Local Review

- `node scripts/manager-refund-contract-smoke.mjs`: 424 checks, including quote freshness, operation identity, authoritative summaries and AZ/EN/RU handoff parity.
- `scripts/manager-refund-browser-smoke.mjs`: 291 checks and 48 screenshots, full-app HTTP/WS mocks plus a development React.StrictMode harness; selection/review/result, server outcomes, lost response, same-request retry, real two-page storage and Web Locks, double click, profile ABA/new-login races, permissions and responsive layout. A resolved operation silently revalidates server context so history labels do not retain an old Pending state.
- Existing regressions passed: workspace contracts 393, workspace browser 703 (84 screenshots), stock contracts 108, item-cancellation contracts 127, realtime-token contracts 18, auth-refresh races 37, tenant boundary browser 33 and notification action races 6.
- TypeScript/Vite build and i18n verification pass. Existing SignalR PURE-annotation and bundle-size warnings remain; they are unrelated to this change.
- Refund screenshots are generated under `dist/manager-refund/` for AZ/EN/RU, 320/390/1440, light/dark. Desktop/mobile screenshots were visually inspected; overflow and action-size assertions also run.
- UI handoff: `docs/manager-order-refund-ui-messages.json`, 86 keys per language, synchronized by the backend chat. No extra domain error keys are duplicated in frontend catalogs.
- The review package includes 46 refund tests (16 real PostgreSQL, 30 unit); the related unit/PostgreSQL package contains 274 tests. The last broad backend run had 2240 passes, one notification matcher failure and 11 Redis skips; a separate matcher/cancellation package passed 26 checks. Do not describe that broad suite as green. No backend file was changed by this frontend checkout.
- Safe interactive preview: `node scripts/manager-refund-preview.mjs --mock`, loopback only, default port 5252. It serves the built real UI with synthetic test APIs; it never proxies or calls production. A restrictive CSP blocks external connections. Demo state is process-local and intentionally supports one operation; restart the preview to reset it. This is not an alternative production backend or proof of real bank integration.
- Preview URL: `http://127.0.0.1:5252/admin/orders/1048/refund?restaurantId=1`. Root GET 200 and rendered products were checked. No production login/payment/refund was used; a separate local UI/controller/service/PostgreSQL harness passed 17 HTTP checks with synthetic authentication; full production authentication and live bank integration remain outside this validation.

## Changed Files

- `ManagerRefundPage.tsx` owns routing/context selection. `useManagerRefundController.ts` owns operation lifecycle, recovery and session guards; `ManagerRefundController.tsx` renders its state.
- `managerRefundContracts.ts` owns response validation and compatible type re-exports, `managerRefundApi.ts` owns HTTP transport, `managerRefundModel.ts` owns pure quote/identity/presentation transformations, and `managerRefundMessages.ts` owns error/blocked codes. Existing API exports remain compatible.
- `ManagerRefundFlow.tsx` has selection/review/result panels with shared layout and retained focus/simulation state. `managerRefundIntent.ts` retains tab-local recovery and Web Locks; `ManagerRefundBlocked.tsx` and `ManagerRefundEntry.tsx` share blocked reason handling.
- Narrow entry/route/endpoint wiring in `WorkspaceOrdersPage.tsx`, `app/router.tsx`, `shared/api/endpoints.ts`; AZ/EN/RU catalogs.
- Four manager-refund scripts (fixtures, contracts, browser, local preview), CI contract step, legacy workspace mock's mixed-rollout 404, and these two task documents.
- Index is empty; no commit/push/merge/deploy. Other worktrees and prior unrelated changes remain untouched. Backend source and UX/UI prototype files were not edited here.

## One named type per file

Each of the 18 named TypeScript aliases/interfaces lives in its own file under `src/features/managerRefund/types/`. The index file only re-exports types. `ManagerRefundRecoveryError` has its own class file. Existing import paths keep compatible re-exports. Backend DTOs, requests, commands, queries and their seven handlers are separate files in the corresponding backend namespace.
