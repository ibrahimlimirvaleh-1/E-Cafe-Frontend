# Catalog Filter Visual Polish

## Scope And Checkout

2026-12-15, Asia/Baku. Branch `fix/catalog-filter-visual-polish`.
Checkout: `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/catalog-filter-polish/E-Cafe-Frontend`.
Base/HEAD: `b22ec9f8ddd6f21b043a57da8085d735579eae21` (updated dev containing #143).

The supplied 44.2-second recording was inspected in Video Understanding (frames only): the 24px long-name difference, duplicate input/wrapper focus and empty loading grid were confirmed. The approved v2 handoff was read without changing UX source. This is frontend presentation only: no API, backend, database, filter application, pagination, auth, or stale-response policy change. No commit/push/merge/deploy.

## Changes

- Scoped catalog styles now outrank the older global catalog rules. Stable 8:5 media, one-line brand slot (including no brand), two-line name slot with full link/title accessible text, single-line address with full map action, stable contact/schedule/footer slots. No hard total card height. Short/long, missing photo/brand/phone and final-row cards have consistent footprints; single results keep the grid column width.
- Missing or failed catalog photos use a neutral Lucide ImageOff placeholder, not a large white PNG brand block. The shared icon files/SafeImage and other pages are unchanged.
- Unified filter panel, native checkbox/radio semantics with selected/hover styling and forced-colors native fallback. Controls retain 44px touch dimensions rather than the prototype's smaller desktop variant. New pending-draft note is informational only; typing never applies or sends a request.
- Maximum input opens/closes through a 180ms grid/opacity transition; the closed panel is inert and hidden from assistive technology. Reduced motion disables transitions. Other focus-visible styles remain.
- Search has one subtle wrapper focus indicator; only its nested input resets border/outline/shadow. Focus does not change border geometry.
- Result count and applied chips share a reserved toolbar, removing the first-chip desktop grid shift. Multiple/long chips can wrap naturally, without hidden scrolling or clipping.
- Loading substitutes noninteractive skeleton slots using the last visible count only. Old restaurant data is not retained or shown as a new query; request/locale/auth ownership remains in the unchanged read hook.

## Evidence

Before measurement with the same synthetic fixture: short cards 471px, long card 495px (24px difference). The focused nested input had its own solid outline and 4px shadow in addition to its wrapper indicator.

Final source:

- `npm run build`: PASS (TypeScript + Vite; existing SignalR PURE/chunk warnings only).
- `npm run lint`: PASS (repository TypeScript script).
- `catalog-filter-polish-smoke.mjs`: 95 assertions across four meaningful configurations: 1440 AZ light/normal motion, 1440 AZ dark/reduced motion, 375 EN light, 320 RU dark/reduced motion. Measures card heights/CTA inset/media ratio, full accessible names, mouse/keyboard input focus, non-changing focus geometry, draft/no-request semantics, inert closing max field, loading height (<4% difference), zero old cards during loading, no first-chip desktop shift, single-result width/height and horizontal overflow. Eight screenshots, not 95 independent scenarios.
- Existing `catalog-filters-browser-smoke.mjs`: 266 assertions PASS; 19 screenshots. Full filtered-result expectations remain exact, now matching case-insensitive fixture search. Intentional visual title clamping is checked through retained full accessible text. Missing/broken images are verified through the neutral placeholder and retained rows.
- `catalog-filters-contract-smoke.mjs`: 196 PASS.
- `verify-i18n.mjs`: 3171 matching keys/language and placeholder parity PASS. Existing 37 #143 handoff keys are unchanged; new presentation copy is separate.
- `git diff --check`: PASS. Index empty. Original Desktop checkout and original #143 checkout remain clean; the earlier three dirty D files retain their reviewed SHA256 values.

These are actual built-application browser checks with synthetic API responses, not real combined backend/browser E2E or production data. Physical devices, screen readers and browser-level 200% zoom were not exercised. There is no hard total card height; full names remain accessible at all tested sizes.

## Local Preview And Images

`http://127.0.0.1:5284/`, own hidden PID 36172 at final verification. Loopback listener, root HTTP 200 (`Invoke-WebRequest -NoProxy`), cache-control no-store; actual browser render verified. The preview script serves the compiled app and its own synthetic 25-row paged/filter API (10 rows on page 1). There is **no upstream API**. Optional local preview photos are read from the existing UX asset folder without editing/copying those source assets. Earlier preview ports/processes were not touched.

Images under `C:/Users/mirvaleh.ibrahimli/Documents/Codex/2026-07-20/dem/work/catalog-polish/`:

- `before-1440.png` (baseline catalog CSS, same long-name fixture).
- `after-az-1440-light.png`, `after-az-1440-dark.png`.
- `after-en-375-light.png`, `after-ru-320-dark.png`.
- `loading-1440-light.png`, `loading-1440-dark.png`, `loading-375-light.png`, `loading-320-dark.png`.

## Exact Task Files (10)

1. `src/pages/customer/RestaurantCatalogPage.tsx`
2. `src/features/restaurantCatalog/catalog.css`
3. `src/shared/i18n/catalog/az.json`
4. `src/shared/i18n/catalog/en.json`
5. `src/shared/i18n/catalog/ru.json`
6. `scripts/catalog-filters-fixtures.mjs`
7. `scripts/catalog-filters-browser-smoke.mjs`
8. `scripts/catalog-filter-polish-smoke.mjs`
9. `docs/catalog-filter-polish-ui-messages.json`
10. `docs/catalog-filter-polish.md`

One new key, `ui.catalogPolish.pendingDraft` (AZ/EN/RU), exact copy in the separate handoff. Backend catalogs were not edited. Generated dist/screenshots, logs, dependencies and local runtime configuration are not source changes.
