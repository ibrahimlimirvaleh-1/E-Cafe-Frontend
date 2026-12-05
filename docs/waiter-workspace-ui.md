# Waiter Workspace Design

## Reference And Scope

Implements the latest approved design in the ECAFE UX UI chat: its December 4 polished `ecafe-trello-ui.html` prototype, specifically tables, orders and menu/cart. The user explicitly asked to retain the existing walk-in modal and business logic. Work continues in the isolated `frontend-walk-in-table-sessions` worktree on `feat/walk-in-table-sessions-ui`; the earlier walk-in feature commit `0c87625553cd73deb537956b4a379ab7d853aa00` remains intact. This design is committed separately with explicit user approval.

## Presentation Changes

- My Tables uses compact responsive cards for server-returned assigned sessions. It does not invent empty tables, totals, room names or staff identities absent from the API.
- Orders show product quantities, server unit prices and line totals inline. The existing detail panel remains available for history, notes and cancellation information.
- Kitchen progress is shown only for recognized workflow statuses with a sent timestamp. Unsent, pending-approval, cancelled and unknown states do not falsely claim kitchen progress.
- A desktop side rail shows the table, guests, opening time, departure deadline and authoritative server bill total/balance. It never sums the current order page as a substitute for the session bill. Unavailable totals show a dash, not a fabricated zero.
- The rail actions only switch the existing New Order and Bill views. Mobile retains the top view controls and places the summary below the main content.
- Status filters apply to the currently displayed order page and explicitly say so. Pagination is retained and changing pages resets the filter. Live action eligibility still comes from existing server flags/guards.
- Menu items use product cards with API-provided pictures and a Lucide fallback. The legacy mapper's generic stock-food fallback is not presented as a real product photo. The existing search, category select, cart, notes and quantity controls remain functional.
- No card hover shadows were added. Styling uses existing semantic light/dark tokens and scoped selectors; customer, kitchen and admin layouts are not redesigned.

## Preserved Behavior

WalkInDialog, departure-time consent, UUID/payload persistence, explicit uncertain-result retry, profile/session isolation, order creation, separate kitchen send, stock reservation/consumption/cancellation, serving and billing guards are retained. The prototype's immediate Send button does not replace the existing create-then-send workflow. No cash/card/split-payment functionality or partial-cancellation feature was invented from the mockup. The simulated checkout remains unchanged.

The backend's completed management-route contract is integrated separately: manager closure uses `complete-walk-in-for-restaurant` with ManageReservations; own waiter closure uses `complete-walk-in` with ManageOrders. Both remain bodyless and idempotent. Owner walk-in actions remain hidden as requested; existing reservation-backed owner actions are unaffected.

## Localization

`docs/waiter-workspace-ui-messages.json` contains 17 new UI keys in AZ/EN/RU for central-catalog handoff. The original 29 walk-in keys are unchanged. Both handoffs are checked against the local catalogs by the contract smoke test. Guest counts reuse the existing localized plural keys. The backend chat confirmed exact integration of all 51 design texts into its central catalog; backend commit/release management is separate from this frontend change.

## Verification

- 208 contract assertions, including allowed payloads, both closure paths and localization handoffs.
- 376 mocked browser assertions, covering the full walk-in/order/send/serve/test-payment/close flow, permission/epoch/race/retry cases, visible product details, local filters, server bill authority and non-mutating view actions.
- Unsent/cancelled/approval-pending/unknown stage checks and image load/error fallback checks pass.
- 96 screenshots: 72 workspace views (4 screens x 3 languages x 3 widths x 2 themes) plus 24 unchanged-modal views. Tests check horizontal bounds and visible control geometry. Transitions are disabled only in screenshot fixtures.
- Existing waiter-workspace and order-realtime SignalR smoke tests pass. The scroll-preservation test triggers refresh without Playwright auto-scrolling the now-longer expanded card list; its scroll and DOM-identity assertions remain intact. Bill-tab selectors use exact accessible names to distinguish the new View Bill shortcut.
- Existing order cancellation smoke and 390 stock-reservation browser assertions pass.
- TypeScript, Vite build and 2599-key i18n checks pass. Existing bundle-size and SignalR PURE-comment warnings remain.
- An existing cancellation smoke assertion was timing-sensitive during the earlier standalone walk-in check; an isolated unchanged rerun passed. No full-suite stability claim is made.
- No production traffic: all browser test HTTP and WebSocket requests are intercepted and all credentials/data are fixtures. The user authorized separate commit/push only, not merge, deployment or production changes.

## Preview And Evidence

- Local dev preview: `http://127.0.0.1:5247/waiter?view=tables`. Authentication requires the compatible local backend at localhost:8080; production fallbacks are disabled.
- Screenshots: `dist/walk-in/workspace-{tables|orders|new|bill}-{az|en|ru}-{1440|390|320}-{light|dark}.png`.
- Representative desktop: `dist/walk-in/workspace-orders-az-1440-light.png`.
- Representative mobile: `dist/walk-in/workspace-orders-ru-320-dark.png`.
- Build output, screenshots, local dependencies and preview logs are ignored artifacts. Earlier unrelated reservation/preorder work remains in its original worktree, not included here.
