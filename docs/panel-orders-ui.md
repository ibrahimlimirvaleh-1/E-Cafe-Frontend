# Workspace Orders UI

## Implementation

- Branch: `feat/panel-orders-ui`.
- Worktree: `C:/Users/mirvaleh.ibrahimli/Documents/Codex/2026-07-20/dem/frontend-panel-orders`.
- Base: refreshed `origin/dev`, `53bf7c7` (includes the committed partial-cancellation and notification-language fixes).
- Approved design: `C:/Users/mirvaleh.ibrahimli/Documents/Codex/2026-12-01/ecafe-ux-ui/outputs/ecafe-panel-orders/index.html`; source `work/panel-orders/prototype.html` in the same design workspace.
- Existing unrelated worktrees are preserved. No stash, reset or source copying from earlier uncommitted work.
- Implementation/testing used no production authentication or live data mutation. Feature-branch commit/push is authorized separately; merge/deploy remain excluded.

## Integration Boundaries

- Replace only `/admin/orders` generic list/detail rendering with dedicated read-only screens. Do not inherit generic edit/delete/create routes, buttons or mock fallback data.
- Keep the existing admin shell, restaurant selector, date inputs, pagination, locale/theme and established semantic tokens; do not copy prototype review controls, fake records, sidebar or custom branding.
- Backend authorization: current selected PlatformAdmin/Owner/Manager role plus `ViewReports`, checked live by the server. Owner does not gain `ManageOrders`; waiter/kitchen/customer stay on their own screens and must not load this financial view.
- Per-restaurant read endpoints: `/restaurants/{restaurantId}/orders/workspace` and its `/{orderId}` detail, through the existing versioned API base. No all-restaurants endpoint.
- List filters: page/size (20 default, max50), paired inclusive restaurant-local `from`/`to` (empty means server default last30 days, maximum92 days), one status ID, server-supported source ID, table ID and max100-character order/table search. No person-name/contact search.
- Monetary values and quantity facts come from the server. Detail bill is a whole table-session aggregate, never a per-order paid/unpaid flag. Timeline timestamps are shown only when present; no invented stage times.
- Existing order mutation, cancellation decision, stock reservation/consumption/release and payment policy remain untouched. Cashier #117/cash/split is excluded.

## Final Contract and Design Adaptations

- Server `statusGroup=active|completed|cancelled` powers the tabs (omit for all). Active excludes Served/Closed/Cancelled; completed is Served/Closed. Exact status intersects the group. Only the selected group's real `totalCount` is displayed; no client-page or invented global counters.
- Prototype search includes waiter name, but the approved API explicitly excludes person search. The real placeholder/label must reflect order/table only.
- Initial list contract has waiterUserId, not waiter display name. Do not invent names or fetch the global users list to reproduce mock names.
- Date controls use the supported inclusive range, not the mock's single date.
- Stable list/detail DTOs are implemented. Initial/cancelled/remaining quantities and remaining line totals stay distinct; pending cancellation selections are displayed without subtracting them again.
- Nullable review bill amounts show a dash, never a fabricated zero. Missing legacy bill data does not create a payment panel. Restaurant-local IANA timezone controls timestamps.
- Restaurant options use `GET /orders/workspace/restaurants?pageNumber=1&pageSize=20&search=...` with bounded previous/next paging. A separate exact `restaurantId` lookup resolves selected metadata outside the current page, including IDs beyond the first100. Never call the broad `/restaurants/getAll` endpoint.
- Owner/manager options stay in their selected role; selecting another permitted branch switches the existing verified profile. Kitchen/waiter/customer cannot load workspace finances. Platform admin must choose a restaurant.
- Once the unfiltered server options confirm exactly one restaurant and it is selected, list/detail show the existing readonly restaurant label (no dropdown, empty option or chevron). A single search result or last-page item does not imply a single restaurant; those keep remote selection/search available.
- Only the orders route allows a verified same-role profile transition before redirecting; financial reads remain gated until the chosen scope is verified. This avoids an unintended dashboard redirect on branch changes without broadening other modules.
- Table-filter errors (including inactive-contract403) show a warning but do not hide order history.
- Source options come only from `GET /restaurants/{restaurantId}/orders/workspace/sources`: direct array `{id,code,name}` through the existing API envelope. Names use the request language; no separate language query, enum-generated dropdown or local fallback list. The backend creation-capability catalog currently supports Customer/Waiter. Existing System/Admin facts remain labelled in unfiltered history/detail, not offered as supported creation-source filters.
- A positive source ID must also exist in loaded server metadata before a filtered order request can run. Metadata errors/404/malformed data disable the filter and expose retry without inventing choices; unfiltered history remains usable unless access is denied. No choices disables the control. Locale/restaurant/auth changes clear old metadata and abort stale requests, including A-B-A and new-login races.
- Requests abort on query/scope changes and reject stale auth/profile/ABA responses. Manual/live refresh keeps same-query rows and pagination visible; denied/missing results clear sensitive data. No document reload or added polling.

## Verification

- `node scripts/panel-orders-contract-smoke.mjs`:353 checks, including query/date limits, groups, strict identity/page metadata, nullable money, minimal restaurant pagination/search/exact lookup, source metadata parsing/no hardcoded capability allowlist, legacy source projection, roles and translation parity. Added to CI.
- `node scripts/panel-orders-browser-smoke.mjs`:388 checks; intercepted HTTP and WebSocket only; all six roles, global/selected role difference, same-role branch switching, filters, server pagination, off-first100 metadata, error/retry/403/404/empty, out-of-range recovery, cancellation quantities, nullable billing and stale profile/login/ABA responses. Real mocked SignalR events retain page/rows and document identity, ignore other branches and deduplicate repeated event IDs. Single-restaurant readonly list/detail is verified for admin/owner/manager while multi-choice and one-search-result selectors remain interactive. Dynamic sources cover server labels, future IDs without a separate UI allowlist, no fallback on failed/empty/malformed metadata, unavailable URL filters, retry, and delayed locale/restaurant/login responses.
-60 screenshots with horizontal-overflow/untranslated-key checks: the original48 at320/390/768/1440 widths, AZ/EN/RU, light/dark, plus12 single-restaurant views across admin/owner/manager at320/1440 in both themes. Representative files: `dist/panel-orders/list-az-1440-light.png`, `dist/panel-orders/detail-ru-320-dark.png`, `dist/panel-orders/single-restaurant-3-1440-light.png`.
- Existing regressions passed:108 stock contract checks,390 stock browser assertions;127 partial-cancellation contracts,277 partial-cancellation browser checks;33 tenant-boundary scenarios; order realtime SignalR smoke; customer create/retry/waiter-approval/kitchen-isolation/session guards.
- TypeScript/Vite build passed. Existing SignalR annotation and large-chunk warnings remain. `verify-i18n.mjs`:2711 matching nonempty keys/placeholders across AZ/EN/RU.
- No live API/backend integration was performed; backend verifies its API/PostgreSQL implementation separately. No new mutation, cashier or payment policy is introduced by this screen.

## Local Preview

- Dev URL: `http://127.0.0.1:5250/admin/orders` (root HTTP200 verified).
- Proxy/public API origin is deliberately `http://127.0.0.1:9`; production `.env.local` is not copied. Real account login/data are intentionally unavailable in this isolated preview.
- Safe captured UI: `http://127.0.0.1:5250/dist/panel-orders/list-az-1440-light.png` and `http://127.0.0.1:5250/dist/panel-orders/detail-ru-320-dark.png`.
- Screenshots are ignored build artifacts, not tracked source. Rebuilding `dist` removes them; rerun the browser smoke to regenerate.

## Files and Handoff

- Feature: `src/features/workspaceOrders/{workspaceOrdersApi,useWorkspaceOrderRead,workspaceOrderPresentation}.ts`.
- View: `src/pages/admin/WorkspaceOrdersPage.tsx`, `workspace-orders.css`.
- Integration: `src/app/router.tsx`, `src/shared/api/endpoints.ts`, `src/shared/config/adminPermissions.ts`.
- Shared `RestaurantSelectField.tsx`: optional bounded remote search/paging mode; existing static callers retain their behavior and are covered by stock regression tests.
- Tests/CI: the two `scripts/panel-orders-*-smoke.mjs` scripts and `.github/workflows/ci.yml`.
- Localization: AZ/EN/RU catalogs and `docs/panel-orders-ui-messages.json`,88 keys per language. The dynamic-source follow-up adds only `ui.panelOrders.sourcesLoading` and `ui.panelOrders.sourcesFailed`; this handoff is shared with the backend catalog.
- Handoff absolute path: `C:/Users/mirvaleh.ibrahimli/Documents/Codex/2026-07-20/dem/frontend-panel-orders/docs/panel-orders-ui-messages.json`.
- This report is the seventeenth related source/document/test file. Environment files, screenshots, build output and unrelated worktree changes are excluded from the feature commit.
