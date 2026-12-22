# Catalog Rating Filters

Status: local implementation complete. The catalog uses the agreed real API contract; no release or deployment is claimed.

## Workspace

Isolated `feat/catalog-rating-filters-ui`, base `fb24408610792b9111a87e27c0c542e9c6cb8901`. Existing 360-degree and other worktrees are not edited. No commit, push, merge, deployment, Trello or production data changes.

## Application

- Reusable rating controls: All / 4.5+ / 4.0+ / 3.0+, native radios and open-now switch, conditional maximum deposit, existing public group options and concise pending state.
- Desktop panel and native mobile dialog, external form association, focus containment/Escape/return, safe-area and visual-viewport resizing.
- Five new AZ/EN/RU keys in `catalog-rating-filter-ui-messages.json` are synchronized exactly to the backend central resource (15 values, no old-copy changes).
- Existing public catalog helper paragraphs for opening hours/date/maximum are removed without removing field errors or accessible labels. The standard title is the literal restaurant category, and draft status is concise.

## API And Compatibility

Existing `GET /api/v1/public/restaurants` accepts optional `MinimumRating`: omitted/blank means All; choices are 3, 4 or 4.5. Equivalent decimal representations such as 4.50 are valid server input. Malformed, repeated or other values return 400. MVC validation may return `ValidationProblemDetails` without an error-code member; the UI treats this as a failed request, not an unfiltered success. Groups still use the existing public groups endpoint.

The backend canonical visible-review raw aggregate is filtered before global count and pagination, combined with the existing filters. Display rounding is not the predicate: raw 4.49 can display 4.5 while remaining excluded at minimum 4.5. The frontend sends the threshold and renders the server page/count; it does not filter the current page or calculate review averages. Unrated restaurants remain in All only.

Only catalog date selection is removed. Catalog requests always omit `ReservationDate`; deposits and their date are supplied by the server using each restaurant's local today. Legacy catalog URL `ReservationDate` parameters (case-insensitive) are removed with history replacement, retaining other parameters/hash/router state. Direct old API callers may still send the existing date parameter. Reservation forms and their date-specific deposit behavior are unchanged.

Search/filter edits are draft-only until Search/Apply. Applying resets page one; pagination preserves applied parameters. Maximum deposit remains exact decimal serialization, blank means no bound, negative/invalid input blocks submission. Real group metadata, missing selection/error handling and ungrouped restaurants remain supported. Existing request abort, language/session-scope and late-response protections are reused. Old cards are not presented as a new query's results. No speculative target-route or panorama preload is added.

The mobile dialog uses native modal semantics, body scroll locking, opener focus return, Escape, resize cleanup and visual-viewport keyboard space. Only one control surface is mounted. Invalid pending maximum can reopen the dialog from Search; focus returns to the actual opener. Reduced-motion rules are scoped to this catalog and override higher-specificity transition declarations.

## Verification

- Final TypeScript (`tsc -b`, also the repository lint command) and Vite production build: PASS. Vite reports existing SignalR PURE-annotation warnings; no zero-warning claim.
- Isolated real-Chrome component harness: 41 checks, three languages, 320/390/desktop, light/dark, radio keyboard, native modal focus, external form submission, draft preservation and invalid maximum. Harness lives outside Git at `dem/tmp/catalog-rating-filters/components.mjs`.
- `catalog-filters-contract-smoke.mjs`: 241 checks PASS (query whitelist, exact decimal, AND parameters, strict pages, legacy date API/URL behavior, copy parity).
- `auth-refresh-race-smoke.mjs`: 37 checks PASS.
- `catalog-filters-browser-smoke.mjs`: 365 built-app Chrome checks and 21 screenshots, synthetic API responses. Three languages, 320/390/1440, themes, draft/apply/count/paging, boundary/unrated/AND, focus/keyboard/viewport, 400/error/retry and late response isolation.
- `catalog-filter-polish-smoke.mjs`: 91 built-app visual/focus/loading checks and eight screenshots PASS against the explicit mock preview. Old details-panel/inert assertions were adapted to the new dialog and conditional field unmount. An assertion exposed a real reduced-motion CSS specificity issue, fixed in the final build.
- Catalog language parity: 3625 keys/language PASS.
- `catalog-rating-api-smoke.mjs`: 50 checks PASS using the actual compiled app, real Kestrel/controllers/MediatR/services/repository and isolated GUID PostgreSQL. Only the two allowlisted public catalog/groups GET requests are forwarded unchanged; shell/auth/localization remain fixtures. All 25, minimum 4.5 = 1, minimum 4 = 23 (real page two), minimum 3 = 24; open/minimum/max AND = 22, adding brand = 1. The raw 4.49 row was excluded at 4.5. Los Angeles received local December 14/deposit 10 while Baku used December 15; hidden legacy URL date was not injected into actual HTTP requests. No application write requests. Backend owner verified host exit, database drop and owned PG shutdown.

The first combined run preceded only the final reduced-motion CSS override; API/query/application logic was identical. A second fresh isolated host/database run (`combined-02`, run ID `e615602b9ce6494292a6690317467d0e`) repeated all 50 checks PASS on the exact final build. The two runs are repeat evidence, not 100 distinct cases. Backend independently reports Release build with zero warnings/errors and 267 passing focused/related tests, including 31 new rating cases. These are not additional frontend test counts.

## Boundaries And Preview

The paired backend must be deployed with this frontend filter; an older server could ignore the unknown query field. No new capability/version handshake was invented. No full production authentication, private-media/cloud storage, physical phone/soft keyboard or full-system E2E claim. Viewport emulation is not a physical keyboard test. Existing 360-degree and other task worktrees are preserved, not rebased into this dirty branch or represented as tested by this package.

Explicit synthetic-data preview: `http://127.0.0.1:5317/`, started with `scripts/catalog-filters-preview.mjs --mock`. It never falls back to an upstream API. Test CC0 images are confined to `scripts/fixtures/catalog-rating`, not production assets/imports. Synthetic names, ratings and rows are not production seed data.

Outside-Git evidence: `dem/tmp/catalog-rating-filters/{browser-final,polish,real-api,real-api-final}`. Owner final file hashes and exact proof boundaries are in `dem/work/catalog-rating-filters/frontend-manifest.json`; the earlier preparation manifest is retained as historical. No formal Code Review, staging, commit, push, merge, deployment or live mutations were requested or performed for this task.
