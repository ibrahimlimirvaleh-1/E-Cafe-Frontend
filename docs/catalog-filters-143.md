# Public Restaurant Catalog Filters (#143)

## Status

Implemented locally on `feat/catalog-filters-143-ui`.
Worktree: `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/catalog-filters-143/E-Cafe-Frontend`.
Base/HEAD: `f9b10ed4101a543861530559f9062d4176b02f38` (origin/dev at branch creation).
No commit, push, merge, deploy, migration, or production API/DB mutation.

Approved design: `ecafe-ux-ui/outputs/ecafe-catalog-filters-143-v1/handoff.txt`.
No prototype data, fixed clocks, fake ratings, cuisine aliases, or contract badges were copied into the application.

## Behavior And Contract

- Draft search, opening status, reservation date, deposit ceiling/free mode, and restaurant group apply together. Search/Enter and Apply use the same native form. Every filter combines with AND on the server, not a current-page client filter.
- Applying, removing a chip, clearing, or changing page size resets page 1. Pagination preserves applied values; unavailable pages recover using authoritative server totals.
- Strict GET `/api/v1/public/restaurants` uses `Search`, `PageNumber`, `PageSize`, `ReservationDate`, `OpenNow`, `DepositFreeOnly`, `MaxDepositAmount`, and `RestaurantGroupId`. No fake data fallback.
- Blank date omits ReservationDate, preserving each restaurant's local today. Every deposit card labels the returned `depositDate`; explicit-date responses must match the request.
- Blank ceiling is unlimited, zero is valid, and comparison is inclusive. Commas normalize to dots without JS floating-point conversion. Canonical .NET decimal precision/range is validated without a two-decimal business restriction or fixed ceiling preset. Invalid input remains visible, receives focus/ARIA error, and never changes the applied result or sends a request.
- Group options come only from GET `/api/v1/public/restaurants/groups`, independent of current results/page. Loading, failure/retry, and a genuinely empty group list are separate. A missing selected group remains visible and clearable, never silently becomes All.
- Cards use server opening status (not browser timezone or an invented default schedule), actual group metadata, dated deposit, image/fallback, address/map, telephone action, and the existing profile route. Opening now is not a future table/reservation guarantee.
- Both reads are abortable, no-store, and keyed by applied query, locale, and auth scope revision. Old/retried/A-B-A responses cannot replace the current request. Public read failure/401 has no authenticated refresh or logout effects.
- Compact cards, desktop sidebar and native mobile disclosure; 44px actions, wrapping labels, light/dark tokens. Existing preselection/order/payment flows are not modified.

## Verification

- `npm run build`: PASS (TypeScript + Vite). Existing SignalR annotation and large-bundle warnings remain; no new build error.
- `npm run lint`: PASS (repository script is TypeScript build).
- `catalog-filters-contract-smoke.mjs`: 193 PASS.
- Existing preselection setting, saved selection, arrival consent, conversion, atomic creation, customer/staff presentation, realtime token, notifications, stock, readonly workspace, and refund contract checks: 2635 PASS. Combined with this task: 2828 PASS.
- `verify-i18n.mjs`: 3170 matching nonempty AZ/EN/RU keys and matching placeholders PASS.
- `catalog-filters-browser-smoke.mjs`: 242 PASS, actual built app with intercepted synthetic API. Covers complete AND draft via Enter, pagination/global totals, filter reset, max comma/zero/invalid inputs, retry vs empty, absent brands, a branch outside page one, missing selected brand after locale change, late/ABA responses, active customer 401 isolation, long text, real missing/broken-image fallback, and out-of-range recovery.
- Browser screenshots: 19 under `dist/catalog-filters-143/` (320/390/1440, AZ/EN/RU, light/dark; plus long/missing-image state). Additional live local preview screenshots: `preview-1440.png` and `preview-390.png`.
- Live loopback preview verified HTTP 200 and actual desktop/mobile render: 10 cards, images nonblank, no horizontal overflow, no page errors. Mobile filter panel initially collapsed.
- `git diff --check`: PASS; index empty.

These browser tests use mocked API responses, not a combined live backend/browser end-to-end test. Backend independently reports 52 focused tests including actual PostgreSQL and MVC binding, with a separate broad serial run. No real server or account was used here.

## Preview And Handoff

`http://127.0.0.1:5283/` (PID 13816 at verification). Synthetic/mock only, no API upstream. Start after build with `node scripts/catalog-filters-preview.mjs --mock`; optional `CATALOG_PREVIEW_PHOTOS_DIR` reads local preview photographs without copying them into production source.

Locale handoff: `docs/catalog-filters-143-ui-messages.json`, 37 new `ui.catalogFilters.*` keys per language, no existing key changes. Backend confirms exact synchronization.

Representative screenshots (absolute):

- `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/catalog-filters-143/E-Cafe-Frontend/dist/catalog-filters-143/preview-1440.png`
- `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/catalog-filters-143/E-Cafe-Frontend/dist/catalog-filters-143/preview-390.png`
- `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/catalog-filters-143/E-Cafe-Frontend/dist/catalog-filters-143/catalog-ru-320-dark.png`

## Exact Task Manifest (19 Files)

1. `.github/workflows/ci.yml`
2. `src/pages/customer/RestaurantCatalogPage.tsx`
3. `src/shared/i18n/catalog/az.json`
4. `src/shared/i18n/catalog/en.json`
5. `src/shared/i18n/catalog/ru.json`
6. `src/features/restaurantCatalog/CatalogFilterState.ts`
7. `src/features/restaurantCatalog/CatalogGroup.ts`
8. `src/features/restaurantCatalog/CatalogPage.ts`
9. `src/features/restaurantCatalog/CatalogRestaurant.ts`
10. `src/features/restaurantCatalog/catalogFilters.ts`
11. `src/features/restaurantCatalog/catalogApi.ts`
12. `src/features/restaurantCatalog/useCatalogRead.ts`
13. `src/features/restaurantCatalog/catalog.css`
14. `scripts/catalog-filters-contract-smoke.mjs`
15. `scripts/catalog-filters-browser-smoke.mjs`
16. `scripts/catalog-filters-fixtures.mjs`
17. `scripts/catalog-filters-preview.mjs`
18. `docs/catalog-filters-143-ui-messages.json`
19. `docs/catalog-filters-143.md`

Generated dist/screenshots, node_modules junction, and preview logs are not task source or staged. Main Desktop checkout remains clean on its original branch. The earlier three dirty reservation-creation/button files in the separate reservation-preselection-e2e worktree remain untouched. Backend and UX files were not edited by this frontend task.

## Independent Code Review — 2026-12-14 (Asia/Baku)

Two scoped findings were reproduced and fixed. P2: MVC decimal.TryParse silently rounded values beyond .NET decimal precision (three requests returned200 instead of400). The binder now compares the normalized original value with its exact decimal representation and rejects rounding; representable values, zero, inclusive bounds and insignificant trailing zeros remain valid. No two-decimal business ceiling was introduced. P3: deleting an applied chip with Enter discarded keyboard focus; chip removal and Clear now return focus to the visible search field. The focus test was red before the fix and passes after it.

Public restaurant DTOs, queries/handlers, projection/deposit helper types and the fixture clock now occupy separate named files. Namespace, CLR/JSON contracts, handler behavior and business policy are preserved. Two aggregate files are replaced by their individual type files; the final manifest marks these deletions explicitly. Frontend maximum serialization removes duplicate normalization and an unnecessary non-null assertion. Only this catalog package was refactored; no schema/entity/migration, new sort, finance transaction, reservation/preselection or stock policy was added.

Final independent verification:

- Release solution build:0warnings/0errors.
- Final complete SERIAL native suite:2546passed/0failed/302skipped,2848total. Optional external database/Redis environments were deliberately not supplied; skip outcomes were counted from TRX results rather than trusting its notExecuted counter. This does not prove default parallel CI stability.
- Real isolated PostgreSQL + MVC/route/cancellation focus:58passed/0failed/0skipped. Separate HTTP precision suite:21passed/0failed/0skipped, including three previously red lossy cases plus exact minimum/maximum/trailing-zero checks. Suites overlap and their counts are not additive.
- Only the explicitly authorized stopped PG16 GUID cluster at127.0.0.1:16843 was temporarily restarted. Fixtures used their own GUID databases; the cluster was stopped in finally and no cluster directory was deleted. No production/user database was used.
- Frontend final TypeScript/Vite build and TypeScript lint passed, with existing SignalR PURE/chunk warnings. Contracts/auth:2868 assertions (196 new catalog checks,2635 related checks,37 auth races). I18n3170 keys per language,111 exact frontend/handoff/backend UI values.
- Actual built-app browser with intercepted synthetic API:247checks/19screenshots. Coverage includes AND/global total/paging, local-today/explicit-date contract, zero/comma/blank/invalid maximum, metadata retry/unavailable group, late/A-B-A/locale responses, public401 isolation, keyboard/chip focus, responsive/dark/long text and missing images. Desktop AZ and mobile RU screenshots were opened for visual inspection.

The implementation handoff reported an earlier default-parallel cancellation-message matcher failure in English; it passed separately/serial and the matcher was not changed. That history remains a parallel stability risk, not a newly green CI claim. The final serial suite includes the last soft-deleted-group guard and all review changes.

Frontend browser HTTP is mocked; no combined frontend-to-real-backend/DB E2E, production auth, physical screen-reader/device, deployment or real bank proof is claimed. Catalog reads capture one service clock instant for opening/local date but do not promise a full database snapshot across separate reads. Server filter/total/pagination authority and existing timezone/deposit/public eligibility policies remain.

Both feature branches remain uncommitted, indexes empty. Main Desktop frontend, old D worktree's three local button changes and unrelated backend files remain untouched; AlertRelay/Properties contents were not read, changed or staged. Exact status/path/SHA256, deletion markers, test/log/asset hashes and remaining limits are in Code Review outputs/catalog143-review-manifest.json; full report outputs/catalog143-review.md. Separate post-review human commit/push approval is pending. No stage, commit, push, merge, deploy or live mutation was performed.
