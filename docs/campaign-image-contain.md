# Campaign Image Display Fix

## Scope

- Branch: `fix/campaign-image-contain`.
- Checkout: `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/campaign-image-contain/E-Cafe-Frontend`.
- Base/HEAD: `68236a5ed92af754a5ed4600c700e4504c10c8e9` (updated dev, includes reviewed #105).
- Only campaign image presentation and its browser regressions change. No API, upload, authorization, image optionality, publication, version, recovery or translation contract changes.
- Source poster is not cropped, resized or changed. The local poster is a test/preview asset only, not an application default.

## Cause and Fix

`object-fit: cover` filled the card but cropped poster edges. Editor preview and mobile added different forced image ratios (2.1 and 1.9), so a complete uploaded poster lost its heading/brand in those views.

All campaign images now share a stable 3:2 frame with `object-fit: contain`, auto height and centered alignment. The entire source image fits without distortion. Wide/portrait images have intentional empty space in the frame. The desktop split layout, stacked mobile/preview layout, text-only cards and broken-image fallback remain unchanged.

## Verification

- Red baseline: the new no-crop browser assertion failed on the unchanged layout (`cover` instead of `contain`). The corresponding before screenshot shows the reported poster heading cropped.
- `npm run lint` (repository TypeScript check): PASS.
- `npm run build` (TypeScript/Vite): PASS. Existing SignalR annotation and bundle-size warnings remain.
- Campaign contracts: 225 assertions PASS.
- Full campaign browser smoke: 310 assertions PASS, 58 screenshots. Includes 36 new public/preview image captures covering the reported 3:2 poster, a 4:1 landscape and a 1:3 portrait at 320/390/1440 CSS pixels, light/dark, with full-image fit, 3:2 frame geometry and no horizontal overflow checks.
- Existing draft/save/publish/unpublish, unknown-response/image recovery, role/restaurant isolation, validation, text-only and broken-image regressions run in the same browser script and pass.
- Tests use the actual built frontend with synthetic intercepted API responses. No combined real backend E2E or production mutation is claimed.

## Local Preview

Loopback mock only, no upstream API:

- Public: `http://127.0.0.1:5286/restaurants/1`.
- Editor: `http://127.0.0.1:5286/__preview/manager`.
- Preview PID at startup: `14124`; root GET returned HTTP 200.
- The separate original #105 preview on port 5285 is untouched.

## Evidence and Files

Artifacts directory: `C:/Users/mirvaleh.ibrahimli/Documents/Codex/2026-07-20/dem/work/campaign-image-contain`.

- `before-public-poster-320-light.png`: old cropped layout.
- `after-public-poster-320-light.png`: complete poster after fix.
- `preview-public.png` and `preview-preview.png`: independent live local preview captures.
- `frontend-manifest.json`: generated task SHA256 manifest.
- Full screenshot matrix: `dist/restaurant-campaigns/image-{public|preview}-{poster|wide|portrait}-{320|390|1440}-{light|dark}.png` (ignored local artifacts).

Exactly three task source files:

- `src/features/restaurantCampaigns/restaurant-campaigns.css`
- `scripts/restaurant-campaigns-browser-smoke.mjs`
- `docs/campaign-image-contain.md`

No commits, pushes, merges, deployments, backend/UX edits or live-content mutations. Other worktrees and previous local changes are preserved; index remains empty.

## Independent Code Review — 2026-12-16

No blocking or actionable defect found in the three-file package. The common contain rule removes crop behavior and duplicated preview/mobile ratios, keeps the full source aspect without distortion, and leaves text-only/broken-image behavior unchanged. No additional application refactor was needed. The image framing ratio is a presentation choice, not a business or upload limit. ACID/DB changes are not applicable to this CSS-only runtime change.

Independent fresh TypeScript/Vite build and repository lint(typecheck) passed; existing SignalR PURE/bundle warnings remain. Campaign contracts225PASS; full built-app mocked-API browser310PASS/58screenshots, including the supplied local poster plus synthetic wide/portrait images in public/preview320/390/1440 light/dark views. No skips/fails in the completed independent run. Before/after poster captures were opened; final desktop/mobile/portrait/wide screenshots were visually checked. The handoff's earlier expected-red cover assertion is historical reproduction evidence, not a pass. Browser API is mocked; no real combined backend E2E or live content mutation is claimed.

Exact three-file scope, base/HEAD, source/log/build-asset hashes and independent result are frozen in Code Review outputs/campaign-image-review-manifest.json and campaign-image-review.md. Index remains empty; no stage/commit/push/merge/deploy. Other worktrees and backend were not edited; AlertRelay/Properties contents were never read. Separate human approval is required after this review.
