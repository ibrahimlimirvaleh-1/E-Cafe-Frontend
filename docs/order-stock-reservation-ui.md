# Order Stock Reservation UI

## Scope and State

- Branch: `feat/order-stock-reservation-ui`.
- Base: `origin/dev`, `b365c50ffddbea5caa52a051842b1011f095216b`.
- Worktree: `C:\Users\mirvaleh.ibrahimli\Documents\Codex\2026-07-20\dem\frontend-order-stock-reservation`.
- Commit/push authorized for this feature branch only; no merge, deployment or production requests. Prior worktrees are untouched (29 pending files in `frontend-hide-preorder`; authenticator recovery worktree remains clean).
- No new dependencies, input DTO fields, routes or permissions.

## Behavior

- Stock lists, movement selection summaries and history show physical, reserved and available quantities separately.
- Missing response fields fall back to reserved=0 and available=physical-reserved. Explicit available=0 is retained. The server's physical `isLowStock` flag/filter is unchanged, and the filter label now makes that distinction explicit.
- Manual decreases are limited to available stock. Known compatible kg/g and l/ml conversions use the selected unit; fractional limits are not rounded up into spendable stock. Unknown/incompatible conversions remain server-authoritative. Purchases/increases are not constrained by the available balance.
- Delete/deactivate/unit-change controls are disabled for known reserved stock. A server `InventoryStockReserved` (name or 5124) failure remains red, preserves the failed input and refreshes the current inventory data, including edit metadata when applicable.
- Kitchen dispatch failures preserve ingredient/required/available/unit details and localize their labels. Recipe failures are also handled without marking the order sent. Existing single-flight dispatch and uncertain-network same-order retry behavior is retained.
- Quantity/reservation changes remain backend-authoritative. This UI does not reserve, consume or release inventory itself and does not invent physical movement history for reservation events.
- Owner/kitchen read-only access and kitchen purchase-cost privacy remain unchanged.

## UX/UI Alignment

- Reference inspected: the latest `ECAFE UX UI` chat and `C:\Users\mirvaleh.ibrahimli\Documents\Codex\2026-12-01\ecafe-ux-ui\work\ecafe-trello-ui.html` refined prototype. It has no inventory-specific mockup; this task adopts its compact typography, restrained surfaces, amber navigation accents and primary/secondary action hierarchy.
- Removed the duplicated large restaurant context card from stock modes. The restaurant selector and stock/movement navigation now share a compact unframed context strip. Selected restaurant query context is retained in the links.
- Stock lists and table sections are unframed; repeated stock rows and genuinely framed forms retain at most 8px corners. Mobile cards distinguish physical/reserved quantities from the available-stock total. Movement selection is a separate summary rail beside the form on desktop and stacks above it on mobile.
- Stock create/edit, movement forms and the history dialog use the same quiet typography, spacing and light/dark semantics. Recipe management, global navigation and waiter order layouts are not redesigned by this stock task; stock dispatch feedback remains functional.
- No backend change was necessary: all three balance fields and guard errors already exist in the agreed additive contract. No API or business semantics changed during this visual alignment.

## Changed Files

- `src/entities/types.ts`, `src/shared/api/ecafeApi.ts`: additive response fields and legacy mapping.
- `src/shared/lib/inventoryStock.ts`: decrease classification and compatible-unit free-stock limits.
- `src/features/inventory/InventoryQuantities.tsx`, `inventory-stock.css`: shared responsive balance presentation; `inventory-workspace.css`: scoped UX/UI alignment.
- `src/pages/admin/InventoryManagementPage.tsx`, `InventoryHistoryDialog.tsx`: stock controls and presentation.
- `src/pages/staff/WaiterSessionOrdersPage.tsx`: dispatch error details.
- `src/shared/api/httpClient.ts`: named/numeric stock errors, without altering auth handling.
- `src/shared/i18n/catalog/{az,en,ru}.json`: 16 new UI keys per language.
- `scripts/order-stock-reservation-{contract,browser}-smoke.mjs`: focused coverage.
- `scripts/inventory-history-smoke.mjs`, `kitchen-recipe-stock-smoke.mjs`: changed balance assertions; bounded notification fixture in history test.
- `.github/workflows/ci.yml`: stock contract check.
- This document and `docs/order-stock-reservation-ui-messages.json`.

## Verification

- 108 contract assertions: additive/legacy response mapping, unchanged physical low-stock semantics, unit conversion/limits, request payload, all three languages, named/numeric 5106/5107/5124 errors with preserved details.
- 390 browser assertions: lists/summaries/history, disabled reserved controls, converted movement limits, stale server 5124 rejection/reload, legacy server UI, roles 1/2/3/4/6, kitchen cost privacy, dispatch details and network retry, compact context/navigation and control overflow checks.
- 97 screenshots, including AZ/EN/RU x 320/390/1440 x light/dark across movement lists, stock lists, stock create, movement forms and history; page/group/control overflow checks passed. Desktop form, mobile dark list, mobile create and history screenshots inspected. Test animations/transitions are disabled for stable theme captures.
- Existing smoke workflows passed: inventory history, kitchen recipe/stock, waiter workspace, order realtime SignalR, admin localization flow and order cancellation.
- Shared HTTP/auth regression checks: 37 auth refresh cases, 33 tenant boundary browser scenarios and 46 true two-tab logout cases passed.
- TypeScript build/lint (`tsc -b`) passed. Vite production build passed; existing large-bundle and SignalR annotation warnings remain.
- i18n verification: 2553 matching nonempty AZ/EN/RU keys and placeholders passed.
- `git diff --check` passed; index remains empty.
- All browser API/WebSocket traffic mocked. No production credentials or mutations used; backend business/transaction integration remains the backend test suite's responsibility.

## Handoff and Preview

- Backend UI catalog handoff: `C:\Users\mirvaleh.ibrahimli\Documents\Codex\2026-07-20\dem\frontend-order-stock-reservation\docs\order-stock-reservation-ui-messages.json` (16 keys, AZ/EN/RU; the final two navigation keys are additive).
- Screenshots: `C:\Users\mirvaleh.ibrahimli\Documents\Codex\2026-07-20\dem\frontend-order-stock-reservation\dist\order-stock-reservation\` (ignored artifacts).
- Local Vite preview: `http://127.0.0.1:5246/`, root HTTP 200 verified. API/proxy explicitly points to `http://127.0.0.1:8080`, not production. Authenticated use needs a local backend; browser smoke screenshots use isolated mocks.
- No additional backend contract changes are needed by this implementation.
