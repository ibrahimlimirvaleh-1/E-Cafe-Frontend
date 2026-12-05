# Order Item Cancellation UI (#107 / #91)

## Status

- Isolated branch: `feat/order-item-cancellation-ui`.
- Worktree: `C:/Users/mirvaleh.ibrahimli/Documents/Codex/2026-07-20/dem/frontend-order-item-cancellation`.
- Base: refreshed `origin/dev`, `007930ff7e797702c3e13bb96fa98787097585c1`.
- Existing full cancellation, kitchen approval, stock-return and waiter/customer integration were inspected read-only.
- The user approved the UX/UI mockup's product selection, quantity and summary layout in the existing modal style. The latest approved general waiter design is already in dev; no uncommitted local design is copied into this worktree.
- The backend contract is integrated. New waiter/customer actions use the approved product/quantity/summary modal; existing full-order cancellation remains separate.
- The user subsequently authorized committing and pushing only this #107/#91 work to its feature branch. Merge, deploy and production API/database mutations remain excluded.
- Upstream initially points to origin/dev because this branch starts there. The authorized push explicitly names `feat/order-item-cancellation-ui`, never dev.

## Integration Boundaries

- `OrderCancellationDialog.tsx` currently lists all order products read-only, then selects a reason. It is used by waiter and customer pages through `useOrderCancellation`.
- `useOrderCancellation.ts` posts the entire order cancellation, then requires the returned order to have the Cancelled status. Its uncertain-result reconciliation makes the same assumption. A partial operation must not reuse that completion criterion or report the whole order cancelled.
- `CancellationRequestDialog.tsx` and `useCancellationRequestAction.ts` manage request/forward/kitchen approve/reject. Their existing request identity and exact stock-return decision reconciliation must remain valid.
- Entry screens are `WaiterSessionOrdersPage.tsx`, `MyOrdersPage.tsx` and `KitchenBoardPage.tsx`. Server capability flags and current role/restaurant scope remain authoritative.
- API/types/mappers live in `src/shared/api/ecafeApi.ts`; route declarations are in `src/shared/api/endpoints.ts`.
- Order responses distinguish order-line `id` from menu-product `itemId`. The approved contract uses order-line ID; separate note/price lines for the same menu product remain distinct.
- Current waiter/customer order lines expose quantity, unitPrice and lineTotal. Kitchen lines intentionally omit prices. A new UI must not invent kitchen prices or leak staff/customer-only fields.

## Approved UI Direction

Preserve the established modal/header/footer style and mobile single-column behavior. Add explicit product selection, a bounded quantity input per selected line, a cancellation reason and a clearly separated summary. Display server-provided monetary data only; any preview calculation is non-authoritative. No cash/card/split-payment or cashier redesign (#117) is part of this work.

Product cancellation quantity and ingredient stock-return quantity are different concepts. Prepared ingredient stock must not automatically return merely because a product quantity is cancelled. Keep the existing kitchen stock-return decision separate.

## Integrated Contract

- POST `/restaurants/{rid}/table-sessions/{sid}/orders/{oid}/cancel-items` and `/public/table-sessions/{sid}/orders/{oid}/cancel-items`.
- Exact body: UUID `requestId`, trimmed reason (3..500), sorted unique order-line IDs and positive integer quantities (1..100 lines). No price, amount, menu-product ID, actor or role is sent.
- `quantity` remains the original count; missing `cancelledQuantity` defaults to zero. Active quantities are `quantity - cancelledQuantity`; fully cancelled lines remain visible as history. Monetary values remain server-provided.
- Server capability flags gate entry. Preparing creates a subset cancellation request; it does not immediately change quantities or the bill. Existing waiter-forward/kitchen-decision/ingredient-return endpoints and one-request limit remain unchanged.
- Request info and kitchen decisions show `cancellationRequest.items` when present, not the entire order. Legacy null items preserve full-order behavior; kitchen models still omit prices.
- Unknown network/malformed responses retain the exact UUID/body and baseline in tab-local sessionStorage before POST. Explicit retry only. A GET is used to reopen the dialog, never to infer this operation completed. Only a matching successful POST response can confirm completion.
- Pending storage keys include user, JWT session/version, selected role and restaurant/table-session scope; no access/refresh token is persisted. Auth epoch, profile revision, mount and per-request ownership guards discard stale results, including A-B-A and old-completion/new-pending races.
- Errors 5129/5130 and named equivalents map to localized validation/conflict messages; failed operations never show success styling.

## Required Validation

After contract approval: focused API/payload and quantity-validation tests; exact UUID/payload replay for uncertain mutations; single-flight; auth epoch/profile/tenant and late-response races; AZ/EN/RU handoff; desktop/mobile light/dark screenshots; existing order-cancellation, cancellation-request, stock-return, stock-reservation, waiter-workspace and realtime regressions; TypeScript, Vite build and i18n checks.

Only intercepted fake HTTP/WebSocket fixtures are permitted. Do not authenticate to production, perform real order/payment mutations or alter backend-owned files.

Before implementation, the unchanged dev baseline passed TypeScript, Vite and the then-2599-key i18n check. Final feature results are recorded below. Vite retains existing large-chunk and SignalR PURE-comment warnings.

## Current Validation

- 127 API/helper/storage/translation contract checks; wired into CI.
- 277 mocked browser assertions and 38 screenshots: waiter/customer AZ/EN/RU, 320/390/1440 light/dark, selection bounds, subset approval/rejection, unchanged pending bill, same-body replay across reload, malformed response, conflict/access failures, terminal-state capability guards and single-flight.
- 41 StrictMode/auth/profile/session/ABA race checks using the real hook in an isolated browser harness.
- Existing full-order cancellation and cancellation-request/customer-forward/kitchen-stock-return smoke suites passed. Their fixtures now select the explicit full-order button and supply the already-existing paged notification contract.
- Existing stock suite: 108 contract checks and 390 browser assertions passed.
- TypeScript/Vite build and 2623-key i18n validation passed. Existing waiter-workspace and order-SignalR smoke suites passed; 46 true two-page cross-tab logout cases and 37 auth-refresh cases passed.
- Handoff: `C:/Users/mirvaleh.ibrahimli/Documents/Codex/2026-07-20/dem/frontend-order-item-cancellation/docs/order-item-cancellation-ui-messages.json` (24 keys per language).
- Screenshots: `dist/item-cancellation/` (ignored). These use only intercepted fake HTTP/WebSocket fixtures, not production login or orders.
- Safe preview: `http://127.0.0.1:5248/dev/order-item-cancellation.html`. Uses the actual dialog with in-memory fake products, no AuthProvider and no network mutation. Demo confirmation only closes the dialog. Close the dialog to change language/theme/preparing mode and reopen it. Root and demo returned HTTP 200; browser render had zero API/WebSocket calls and zero page errors. Vite is bound to loopback only; its proxy target is an unused loopback port, never production.
- The original four dirty walk-in filter files were rehashed at implementation completion and exactly match their preparation hashes. Before the later commit/push authorization, the index was empty and no commit/push had been made. Backend files, merge and deployment remain outside this frontend work.

## Preserved Local Work

The earlier `fix/walk-in-filter-refresh` worktree retains its uncommitted filter fix and walk-in notes. Its four dirty source/doc/test files were hashed before this worktree was created and are checked for byte-for-byte preservation. Other existing worktrees remain outside this task.
