# Menu scope and booking preselection visibility

## Scope and preserved work

Branch: fix/menu-preselection-visibility-ui. Base/HEAD: 7a7530a877b6ee434d9d8927494cfda2ff1620f7 (updated origin/dev, D merged). Checkout: C:/Users/mirvaleh.ibrahimli/.codex/worktrees/menu-preselection-visibility/E-Cafe-Frontend.

This is separate from the previous reservation-preselection-e2e worktree, whose three uncommitted summary-button changes remain untouched. Main Desktop checkout is also unchanged. No backend/prototype/env/package/lockfile edits, production requests, commit, push, merge or deploy.

## Reproduced causes

1. MenuManagementPage left the selected ID empty when neither URL nor stored selection was valid. RestaurantSelectField rendered a single option read-only even though that option was not selected, preventing selection. A stale stored ID must not choose a different restaurant from the verified active profile.
2. Booking public capability was fetched only at mount/scope change. A customer page left open while the manager enabled preselection retained the previous disabled result. The user separately confirmed this was ONLY the already-open-page case, not fresh reload. No backend readiness/capability defect was established; no production deployment equivalence is claimed.

Both were reproduced on the unchanged base build using scripts/menu-preselection-visibility-smoke.mjs --baseline. That diagnostic mode expects the original bugs and is not the normal fixed-build test invocation.

## Changes

- Menu restaurant metadata uses the existing epoch/profile-scoped read helper. Non-platform profiles bind only to their verified active restaurant after it appears in the accessible metadata; no arbitrary first-option selection. URL/store and category/item/edit-metadata reads stay profile-scoped. Platform admin keeps explicit multi-restaurant selection. Owner does not gain menu access.
- A single unselected restaurant option stays selectable; read-only presentation is used only after a matching option is selected.
- useBookingPreselection revalidates the existing no-store public capability on focus, visible/pageshow/online recovery and table selection. Requests are scoped/abort-protected; overlapping signals coalesce with at most one trailing read. No polling, new server event, storage broadcast, rollout flag or client-enabled override.
- Both reservation time and table screens reflect the actual effective capability. Metadata failure hides product entry and shows the existing localized retry message without logging the user out or blocking ordinary reservation.
- Create/send/consent/history/payment/stock mutations and their guards are unchanged. The existing initial-selection page still performs its separate live capability check before submit.

No new translation keys: existing ui.reservationCreate.loadFailed and ui.preselection.refresh are reused. AZ/EN/RU catalog handoff is unchanged.

## Verification

- Targeted: 100 checks / 30 screenshots passed with mocked HTTP/WS only. Manager selected context, stored foreign ID, global owner claim with selected manager profile, admin multi/single-option selection, owner denial, profile switching and late old-account metadata are covered.
- A shared synthetic manager/customer state tests the actual manager PUT UI, public GET, resumed customer table page and a fresh time -> table -> product-menu path. No business mutation is sent outside the mocked origin.
- Off transition, 503/retry without logout, coalesced focus storms and restaurant A-B-A late responses pass.
- Existing contract/auth regression: setting211 + creation189 + A274 + B335 + C285 + auth37 = 1331 checks passed.
- Existing browser regression: setting283 + creation114 + A257 + B349 + C304 = 1307 checks; 190 screenshots (recorded in dist/menu-preselection-regressions.log). These are mocked assertions, not independent real-backend E2E scenarios.
- TypeScript/Vite build and npm run lint pass. Existing SignalR PURE-comment and bundle-size warnings remain. i18n verify: 3094 matching keys/placeholders. git diff --check passes.

Runtime was upgraded during verification: the removed 26.1210 executable was not counted as a successful run. Targeted/final tests use the bundled 26.1213 runtime with explicit native exit-code checks and saved logs.

## Preview and review

Customer-only mock preview: http://127.0.0.1:5266/restaurants/1/tables?reservedAt=2026-12-18T18%3A00%3A00%2B04%3A00&peopleCount=2 . It uses scripts/reservation-creation-preview.mjs --mock with PORT=5266, no upstream API. Manager read-only context is shown in dist/menu-preselection-visibility/manager-az-1440-light.png; customer product entry in customer-choice-az-390-dark.png. Screenshots were visually inspected and overflow checked.

Implementation handoff before independent review: seven task files: this report; scripts/menu-preselection-visibility-smoke.mjs; src/features/preselection/useBookingPreselection.ts; src/pages/admin/MenuManagementPage.tsx; src/pages/customer/ReservationTimePage.tsx; src/pages/customer/TableSelectionPage.tsx; src/shared/ui/RestaurantSelectField.tsx. Exact SHA256s are in ignored dist/menu-preselection-final-manifest.json. Index stays empty; no commit/push.

## Independent review — 2026-12-14, Asia/Baku

The original seven-file frozen handoff was verified against all seven SHA256 values before review. No new blocking behavior, authorization or data-integrity defect was found. The two reported causes are covered by the fix: a manager uses only its verified active restaurant from accessible metadata, and an already-open customer screen revalidates effective public capability on resume or table selection. Backend API/business behavior did not require changes.

Scoped Clean Code refactor: MenuPageMode and RestaurantSelectFieldProps were moved from their changed components into separate named files. No new layer, business flag, permission, translation key or mutable service was introduced. The final package is nine frontend files. Added tests exercise pageshow, online and visibilitychange, in addition to the existing focus/table-selection tests; these verify enable/disable revalidation and preserve the logged-in customer session.

Independent final-build checks:

- TypeScript build/lint and Vite build passed. Existing SignalR PURE-comment and large-chunk warnings remain. Build used emptyOutDir:false to preserve ignored preview/test evidence; no source or environment configuration file was changed.
- Targeted mock browser:112 assertions,30 screenshots. Coverage includes actual selected manager versus global Owner, foreign stored restaurant, platform-admin explicit choice, singleton selection, Owner denial, profile and account changes, late replies, focus storms, scope A-B-A, failure/retry and manager-setting-to-resumed/fresh customer navigation.
- Contracts/auth:211 setting +189 creation +274 selection +335 offer +285 conversion +37 auth-race =1331 assertions; all passed. i18n:3094 matching keys per language, with matching placeholders/plurals.
- Existing final-build browser regressions rerun by review:114 creation +283 setting =397 assertions,84 screenshots. The handoff's broader1307 assertions/190 screenshots were separately verified in its saved log; A257/B349/C304 were not rerun by review because those feature sources were unchanged.
- Manager desktop and customer mobile dark screenshots were opened and visually inspected. Physical devices and screen readers were not tested.

All browser evidence here mocks HTTP/WS. It is not a real backend/DB, production auth/SignalR or deployment proof. No production request, DB/payment/stock mutation, backend test suite or PostgreSQL cluster was needed for this metadata/UI fix. Existing financial and reservation writes were left unchanged; live server authority remains required. Without focus/resume, table interaction or explicit retry, no polling or realtime setting notification is introduced.

Main Desktop checkout, old D worktree's three local summary-button changes and backend AlertRelay/Properties remain untouched. The final branch/base/status, nine exact file hashes, protected hashes, active bundle hashes and proof-log hashes are in Code Review outputs/menu-preselection-visibility-review-manifest.json; the ignored implementation dist manifest is historical. Index empty; no commit/push/merge/deploy. Separate post-review human approval is required.
