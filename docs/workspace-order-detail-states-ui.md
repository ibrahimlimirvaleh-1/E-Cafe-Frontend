# Workspace Order Detail States

## Scope

- Branch: `fix/workspace-order-detail-states-ui`.
- Worktree: `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/workspace-order-detail-states/E-Cafe-Frontend`.
- Base: refreshed `origin/dev`, `bb939d5`, including the previously pushed single-restaurant and dynamic-source work. The earlier worktree was clean and remains untouched.
- Existing Orders design was checked against the ECAFE UX UI chat. Keep its shell, typography, semantic badges, responsive layout and read-only behavior; no new design direction, cashier or refund workflow.
- Preorder/#84 is excluded. Feature-branch commit/push is separately authorized; merge, deploy, real account login and production mutations remain excluded.

## API and Display

- Existing detail GET gains optional `session: {id,statusId,openedAt,closedAt} | null`. The parser checks that ID equals `order.tableSessionId`, validates dates and accepts only session statuses7001/7002/7003.
- Missing `session` is backward-compatible unknown, not Open. Explicit null is allowed only for a legacy order with no table session. No session state is inferred from an order status, order timestamp or bill.
- Remove only the Closed service-timeline stage. Preserve legacy status2006 and `order.closedAt` in the API model, list/filter and existing status badge. For legacy closed orders, Served uses only real `servedAt`; a missing timestamp stays a dash.
- An unframed context summary separates the actual table-session status/timestamps from the whole-session settlement state. Order products/subtotal and whole-table amounts remain separate.
- Bill null is unavailable; review flag or any missing amount is Review; pending flag is Pending; zero total means No payment required, not Paid; a positive balance with credited/paid funds is Partial, otherwise Unpaid. Zero balance with a positive total is Settlement completed, including fully deposit-covered bills.
- No client recomputation of billing amounts or invented card/cash facts. Existing cancellation, stock and payment mutations are untouched; detail still exposes refresh/back only.

## Changed Files

- `src/features/workspaceOrders/workspaceOrdersApi.ts`: additive session parsing and identity checks.
- `src/features/workspaceOrders/workspaceOrderPresentation.ts`: independent session and settlement state helpers.
- `src/pages/admin/WorkspaceOrdersPage.tsx` and `workspace-orders.css`: separate summaries, responsive layout and service timeline change.
- `src/shared/i18n/catalog/{az,en,ru}.json`:15 new keys per language.
- `scripts/panel-orders-contract-smoke.mjs` and `scripts/panel-orders-browser-smoke.mjs`: parser, state matrix, responsive and regression coverage.
- This document and `docs/workspace-order-detail-states-ui-messages.json`.

## Verification

-393 contract checks passed: optional/legacy session, ID/status/date rejection, all settlement branches, deposit-only settlement, existing metadata/query/totals and locale handoff.
- TypeScript/Vite build passed; existing SignalR annotation/large-chunk warnings remain.
-2726 AZ/EN/RU keys have matching placeholders and nonempty values.
- Existing108 stock and127 partial-cancellation contract checks passed.
- Browser coverage includes the existing dynamic-source/auth/permission regressions plus open/served/unpaid, closed/served/settled, full deposit, partial deposit, pending, review, null amount, zero total, cancelled session, no-session legacy and old-backend missing field. Only mocked HTTP/WebSocket traffic is allowed.
-703 browser checks passed, with84 screenshots:60 existing list/detail/source/single-restaurant views plus24 open-unpaid/closed-settled detail views across AZ/EN/RU,320/1440 widths and light/dark themes. Horizontal-overflow and untranslated-key checks passed; representative desktop/mobile images were visually inspected.
-33 existing tenant-boundary browser scenarios passed, including denied/stale/profile-switch protections.
- Git diff/scope checks are clean. All11 changed/new files belong to this task; prior worktrees were not edited. Environment files, build output and screenshots are excluded from the feature commit.

## Handoff and Preview

-15 UI keys: `ui.orderDetailState.*`. Original panel-orders88-key handoff remains unchanged.
- Full handoff path: `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/workspace-order-detail-states/E-Cafe-Frontend/docs/workspace-order-detail-states-ui-messages.json`.
- Backend has synchronized the15-key resource separately; no backend files were edited in this chat.
- Loopback preview: `http://127.0.0.1:5251/admin/orders` (root HTTP200 verified). API proxy/public origin deliberately points to unused `http://127.0.0.1:9`, with fallbacks disabled. Real data/authentication are unavailable in this isolated preview.
- Captured mock views live under `dist/panel-orders/`, including `state-open-unpaid-az-1440-light.png` and `state-closed-settled-ru-320-dark.png`. They are ignored artifacts; rebuilding removes them and rerunning the browser smoke recreates them.
