# Profile Table Cards V2

Local presentation-only implementation of the approved `ecafe-table-profile-cards-v2` handoff. Branch `fix/profile-table-card-polish`, base `245f98d35201551e675be9376d6b8358566e1d18` (fresh origin/dev including the panorama CSP fix). Earlier catalog-rating and other task worktrees are not edited.

## Changes

- Only the public restaurant profile table-card map now renders `ProfileTableCard`. Page headings, panels, grid/breakpoints, routes, booking links and data/capability hooks are unchanged.
- No photo means no thumbnail/fallback/media container. A failed real photo also removes that container through the existing SafeImage error callback. Different/replaced image URLs can render normally; no production placeholder or synthetic image is added.
- Table identity uses the existing real name/number, status and capacity translations. The title is 20px/600 and wraps without truncation. Status remains text plus a small color dot, capacity uses the existing guest count and Users icon. The existing grid stretches cards within a row; no fixed overall height is added.
- Card radius is 15px. The existing `TablePanoramaEntry` appears as an inset neutral action with a gold icon and trailing arrow. Existing public metadata/current-scope gating is reused. No new select/reserve action is added. Mobile/coarse entry has a minimum 44px height; narrow cards can grow for wrapped text.
- Shared TablePanoramaPhoto, viewer/dialog/toolbar, API/auth/admin/manager behavior and reservation table-selection styles are unchanged. The new CSS is scoped to the new profile-card class. No prefetch or hidden viewer mount is introduced.
- No new localization keys, backend synchronization, endpoint/schema or business changes.

## Verification

- Repository lint (`tsc -b`) and Vite production build PASS. Existing SignalR PURE-comment warnings remain; no zero-warning claim.
- Existing `restaurant-profile-layout-smoke.mjs` PASS: AZ/EN/RU, customer/guest/manager, six viewports, no-photo/mixed/broken images, full long-name wrapping, light/dark, unchanged hours/menu/contract/booking link and photo-dialog focus. Synthetic API responses, real compiled React app and Chrome. Fixture MIME handling now correctly serves the existing SVG logo.
- Existing `table-panorama-browser-smoke.mjs`: 178 checks and eight screenshots PASS, including the new no-photo panorama entry at 320px. Actual Pannellum/WebGL canvas and pixel/movement checks, no pre-entry/hover heavy requests, focus/close, unchanged selection/date URL/no booking mutation, permission/read-only/recovery regressions. API/auth/storage responses remain synthetic; simulated admin mutations are test-fixture-only.
- Existing panorama contract suite: 69 PASS. I18n parity: 3697 matching nonempty keys per language PASS, no catalog changes. `git diff --check` PASS.
- Running explicit mock preview on `http://127.0.0.1:5318/__preview/customer`, HTTP 200; two real app cards, no horizontal overflow at 390px. Existing other local previews are untouched. Screenshot fixture names/photos are not production records.

Outside-Git evidence: `dem/tmp/profile-table-card-polish/{layout-final,panorama-final,cards-desktop.png,cards-mobile.png}`. Final six-file hashes: `dem/work/profile-table-card-polish/frontend-manifest.json`.

No real backend/API/DB/provider/production mutation or physical-device E2E is claimed. No staging, commit, push, merge, deploy, Trello changes or formal Code Review were requested/performed for this package.
