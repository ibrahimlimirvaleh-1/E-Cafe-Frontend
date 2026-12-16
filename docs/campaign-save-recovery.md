# Campaign Upload and Save Recovery Fix

## Frozen Scope

- Checkout: `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/campaign-save-recovery/E-Cafe-Frontend`.
- Branch: `fix/campaign-save-recovery-ui`.
- Base/HEAD: `1fe4846c481fd6474a30f5048fb7d8ccd3826f0e` (updated dev including the deployed image-contain fix).
- No commits, pushes, merges, deployments or production upload/save/publish requests.

## Confirmed Causes

1. The user's Network evidence, relayed by the backend chat, shows POST `/api/v1/files/upload` returning 404. The existing frontend central endpoint and backend route are singular `/api/v1/file/upload`. The campaign adapter had incorrectly hardcoded the plural path. The original mock accepted that same incorrect path, so previous passing browser tests did not detect this integration mismatch.
2. The editor passed its combined disabled state as `busy`. After a request failed and the form remained intentionally blocked, it falsely displayed the active saving label indefinitely.
3. Upload failure occurs before a campaign request/intent exists. Offering campaign reconciliation in this state produced a check button with no target: no lookup occurred and the same draft was merely unblocked again.

The upload route now uses `endpoints.files.upload` directly. The multipart `File` field and existing no-blind-auth-replay options are unchanged. No backend alias or contract change is needed. The mock server and intercepted browser API now accept the canonical singular upload route; the wrong plural route explicitly returns 404.

The form now distinguishes `busy` (an active operation, also exposed with aria-busy) from `disabled` (blocked/permission/feed state). A campaign request with unknown outcome still locks edits but no longer claims active saving. Failed uploads retain title, description, selected file and preview without inventing a campaign result. Only an explicit user retry uploads again. An orphan temporary upload after a lost upload response is not claimed as a saved campaign and is not blindly deleted.

Create/parse/transport uncertainty after a campaign POST retains the original UUID/body/image ID and uses by-request lookup plus the existing explicit same-request retry. 401/403 remain denied and do not trigger automatic auth replay or an unlocked mutation. A nonrecoverable pre-request state no longer advertises a no-op reconciliation action. Failure to store a safe create intent stops before POST with the existing recovery-data error.

## Verification

- Red baseline 1: old blocked form displayed the saving label instead of the idle save label.
- Red baseline 2: campaign upload called `/files/upload`, differing from `endpoints.files.upload = /file/upload`.
- Final TypeScript/Vite build PASS. Repository lint (TypeScript) PASS. Existing SignalR annotation and bundle-size warnings remain.
- Campaign contracts: 237 assertions PASS, including direct canonical-endpoint equality, multipart field and no-replay options.
- Campaign browser: 370 assertions PASS, 61 screenshots, actual built frontend with synthetic/intercepted API data.
- New cases: upload 503/network/malformed reply before any campaign POST; draft/text/file retention; no false check button; explicit retry produces one campaign; existing-record edit upload failure; upload 401/403 remains locked without replay; invalid campaign acknowledgement recovers the original saved intent; unknown campaign result is disabled but not busy; wrong plural upload endpoint returns 404.
- Failure screenshots cover AZ desktop/light, EN 390px/dark and RU 320px/dark. Existing campaign publication, version conflict, unknown response/reload, role/restaurant isolation and full-image regressions also pass.
- Existing auth refresh race: 37 cases PASS. Realtime token contract: 18 PASS.
- i18n verification: 3222 matching nonempty AZ/EN/RU keys with matching placeholders/plurals PASS.
- `git diff --check`: PASS; index remains empty.

Real production upload was NOT repeated. This is not a combined real frontend/backend/PostgreSQL E2E claim. The production 404 diagnosis is based on the user's Network evidence plus the independently matching source route, while the corrected adapter and failure handling are verified locally.

## Translation Handoff

One new key; existing text is unchanged. Full handoff now has 51 keys/language:

`C:/Users/mirvaleh.ibrahimli/.codex/worktrees/campaign-save-recovery/E-Cafe-Frontend/docs/restaurant-campaigns-ui-messages.json`

- Key: `ui.restaurantCampaigns.uploadFailed`.
- AZ: `Şəkil yüklənmədi. Kampaniyanın saxlanması göndərilmədi. Şəkli yoxlayıb yenidən cəhd edin.`
- EN: `The image could not be uploaded. No campaign save request was sent. Check the image and try again.`
- RU: `Не удалось загрузить изображение. Запрос на сохранение акции не отправлен. Проверьте изображение и повторите попытку.`

Backend synchronization is complete in the paired review package. All 51 keys per language (153 values) exactly match the backend resource and frontend catalogs; no frontend-owned backend source edit was required.

## Preview and Artifacts

Loopback-only mock, no upstream backend:

- `http://127.0.0.1:5287/__preview/manager`.
- `http://127.0.0.1:5287/restaurants/1`.
- PID at verification: `20868`; root HTTP 200.
- Independent live preview check: injected upload 503 retains editable fields and no check action; explicit retry sends `/api/v1/file/upload`, then one campaign draft POST. No plural upload request is made. Only synthetic local mock state changes.
- Screenshot: `C:/Users/mirvaleh.ibrahimli/Documents/Codex/2026-07-20/dem/work/campaign-save-recovery/preview-upload-error.png`.
- Browser screenshots: `dist/restaurant-campaigns/upload-failed-{503|network|invalid}.png` (ignored artifacts).
- Generated SHA256 manifest: `C:/Users/mirvaleh.ibrahimli/Documents/Codex/2026-07-20/dem/work/campaign-save-recovery/frontend-manifest.json`.

## Exact Task Files

11 task files:

- `src/features/restaurantCampaigns/campaignApi.ts`
- `src/features/restaurantCampaigns/RestaurantCampaignManager.tsx`
- `src/features/restaurantCampaigns/CampaignDraftForm.tsx`
- `src/shared/i18n/catalog/az.json`
- `src/shared/i18n/catalog/en.json`
- `src/shared/i18n/catalog/ru.json`
- `scripts/restaurant-campaigns-contract-smoke.mjs`
- `scripts/restaurant-campaigns-browser-smoke.mjs`
- `scripts/restaurant-campaigns-preview.mjs`
- `docs/restaurant-campaigns-ui-messages.json`
- `docs/campaign-save-recovery.md`

The prior image-contain worktree/commit `cdcb9e4` stays untouched. Main Desktop checkout and old unrelated reservation-preselection work remain preserved.

## Independent Code Review — 2026-12-16

No open blocking/actionable finding in this scoped package. The campaign adapter uses the existing central singular upload endpoint, matching Routes.File.Upload and FileController, without adding an alias. Both mocks now reject the wrong plural upload path. The active busy flag is distinct from disabled/recovery state, including aria-busy. Upload errors before any campaign POST preserve the text/file and remain explicitly retryable; unknown create outcomes retain the original UUID/body/image ID for lookup/same-intent recovery. Auth denial stays locked and does not trigger generic auth replay. Scope/late-response checks and the single-flight guard remain. No additional runtime refactor was needed.

Independent verification: backend Release solution0warning/0error;78campaign/HTTP/image/file/localization tests plus68upload-safety/localization-structure tests passed (146disjoint tests,0fail/0skip). Frontend fresh TypeScript/Vite/lint(typecheck),237campaign contracts,37auth races,18realtime token contracts,370mock-browser assertions/61screenshots and3222i18nkeys passed. All153handoff/backend/frontend values exactly match. Existing PURE/chunk warnings remain. RU mobile upload failure was visually inspected; it retains the file/draft, shows an idle save label and no false reconciliation action.

The full backend suite, PostgreSQL, production JWT/storage, live upload and combined real frontend/backend E2E were not run for this localization/adapter/UI change. Historical implementation red baselines are not counted as independent passes. Business API, security, upload validation and financial/DB transactions are unchanged; no ACID transaction addition is applicable. Source was frozen before this review; only this documentation was refreshed by the reviewer. Exact2backend+11frontend paths/hashes are in Code Review outputs/campaign-save-review-manifest.json. Indices empty; no stage/commit/push/merge/deploy. Human final approval is pending.
