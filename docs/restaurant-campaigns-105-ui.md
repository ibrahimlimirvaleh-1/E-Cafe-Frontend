# Restaurant Campaigns #105 - Frontend

## Scope and Source Freeze

- Checkout: `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/restaurant-campaigns/E-Cafe-Frontend`.
- Branch: `feat/restaurant-campaigns-ui`.
- Base/HEAD: `491575139b8a361505c6b6c996a206c739d1d901`.
- Implements the approved A/profile section, not the alternate login popup.
- Manual lifecycle approved by the user: save draft, explicit publish, edit, manual unpublish. No scheduler, expiry, archive, notification, discount, payment or reservation mutation.
- No commits, pushes, merges, deploys or production API/DB requests. Index remains empty.

## Behavior

The public restaurant profile has a separate Campaigns section while retaining its booking, tables, menu and contact navigation. Published content uses the real public campaign API. Optional images have a scoped API URL; missing/broken photos collapse to text-only content without a fake replacement. Long descriptions use native details, and all customer/manager content is rendered as escaped plain text.

The editor is restricted to the verified selected Manager profile, its own restaurant and EditRestaurantInfo permission. It reads server limits (title 120, body 600), validates and focuses invalid fields, supports the existing private temporary image upload, and provides a local-only preview. Save/publish success requires a parsed server acknowledgement. Owner/admin/waiter/kitchen/customer receive no new editing rights.

Draft create journals retain a UUID, normalized text and optional image file ID in sessionStorage, scoped to user/session/role/restaurant. No token is stored. Transport uncertainty blocks new writes; by-request lookup and an explicit same-key retry recover the original intent. An uncertain uploaded image is not deleted or uploaded again. Edit/version conflicts preserve the unsent draft until explicit current-state review. Scope changes abort UI work; late responses cannot announce success in another restaurant or clear the original recovery journal.

API contract: `/api/v1/restaurants/{rid}/campaigns` (manager list/create), `/{id}` (read/edit), `/{id}/publish`, `/{id}/unpublish`, `/by-request/{uuid}`, and `/{id}/image` (authenticated blob). Public list/image use `/api/v1/public/restaurants/{rid}/campaigns`. Cursor pages contain up to 30 records ordered by descending ID. No guessed dates, lifecycle states, extra rights or fake persistence fallback are used.

## Final Checks

- TypeScript (`npm run lint`): PASS. This repository's lint command is typechecking, not a separate ESLint run.
- `npm run build`: PASS, TypeScript + Vite. Existing SignalR PURE annotation and large-bundle warnings remain; no build errors.
- Campaign contract/validation/recovery/locale script: 225 assertions PASS.
- Campaign browser script: 152 assertions PASS, 22 screenshots, actual production build with intercepted synthetic API responses.
- Existing contracts PASS: catalog 196; preselection settings 211; saved selection 274; arrival offer/consent 335; conversion 285; initial reservation selection 189; realtime token 18.
- Existing deterministic auth/refresh race script: 37 cases PASS.
- Localization verification: 3221 matching nonempty AZ/EN/RU keys with matching placeholders and plural checks PASS.
- `git diff --check`: PASS.

Browser coverage includes public AZ/EN/RU at 320/390/1440 widths in light/dark, manager AZ/EN/RU small-screen forms, reduced motion, native details, validation/focus, publication confirmation focus/Escape, private image bearer reads, delayed image vs typed draft, invalid image/no upload, draft/publish/unpublish, server rejection, read error/retry/empty, broken photo, cursor load-more, and escaped long content. A 720 CSS-pixel viewport with DPR 2 emulates the effective reflow width of a 1440px display at 200%; this is not a physical browser-chrome zoom test.

Recovery tests cover dropped create before/after persistence, reload, same UUID/body retry, unknown create with image (one upload, no compensation delete), double-click single-flight, and late create after navigation to an unauthorized restaurant, followed by original-scope recovery. Contract tests cover owner/session/restaurant journal isolation. General auth regression is separate; a complete live multi-profile/cross-tab campaign E2E is not claimed.

There was one test-harness failure during QA: the busy save button changes its label, but the test queried the idle label. The locator now targets the actual submit button; the final full campaign browser run passes. No production code was changed to bypass this test.

## Preview and Evidence

The loopback preview is MOCK ONLY, with no upstream backend or production credentials:

- Public: `http://127.0.0.1:5285/restaurants/1`.
- Manager: `http://127.0.0.1:5285/__preview/manager` (sets a local fixture cookie, redirects to the editor).
- Customer reset: `http://127.0.0.1:5285/__preview/customer`.
- Hidden preview process PID at verification: `36332`.
- Root HTTP 200 and actual public/manager rendering independently verified with Playwright.
- Demo image is the approved UX fixture asset, not a production default post/image.

Screenshots:

- `dist/restaurant-campaigns/public-az-1440-light.png`
- `dist/restaurant-campaigns/public-ru-320-dark.png`
- `dist/restaurant-campaigns/manager-draft-az-1440.png`
- `dist/restaurant-campaigns/manager-ru-320-dark.png`
- Independent preview captures: `C:/Users/mirvaleh.ibrahimli/Documents/Codex/2026-07-20/dem/work/restaurant-campaigns/preview-public.png` and `preview-manager.png`.

Screenshots/dist/logs are ignored local artifacts, not task source. These frontend tests do not claim combined real frontend/backend/PostgreSQL E2E. Backend HTTP/auth/storage/file-lock tests are owned by the backend chat and must be reported separately.

## Translation Handoff

`docs/restaurant-campaigns-ui-messages.json` contains exactly 50 `ui.restaurantCampaigns.*` keys per language (150 values), unchanged since backend synchronization. No existing translation keys were edited. Full path:

`C:/Users/mirvaleh.ibrahimli/.codex/worktrees/restaurant-campaigns/E-Cafe-Frontend/docs/restaurant-campaigns-ui-messages.json`

## Exact Task Paths

30 task files after review, including this report:

- `.github/workflows/ci.yml`
- `src/app/router.tsx`
- `src/pages/admin/RestaurantDetailPage.tsx`
- `src/pages/admin/RestaurantCampaignsPage.tsx`
- `src/pages/customer/RestaurantProfilePage.tsx`
- `src/shared/i18n/catalog/az.json`
- `src/shared/i18n/catalog/en.json`
- `src/shared/i18n/catalog/ru.json`
- `src/features/restaurantCampaigns/Campaign.ts`
- `src/features/restaurantCampaigns/CampaignContent.ts`
- `src/features/restaurantCampaigns/CampaignDraft.ts`
- `src/features/restaurantCampaigns/CampaignDraftForm.tsx`
- `src/features/restaurantCampaigns/CampaignFormRules.ts`
- `src/features/restaurantCampaigns/CampaignPage.ts`
- `src/features/restaurantCampaigns/CampaignRequest.ts`
- `src/features/restaurantCampaigns/RestaurantCampaignCard.tsx`
- `src/features/restaurantCampaigns/RestaurantCampaignsSection.tsx`
- `src/features/restaurantCampaigns/campaignApi.ts`
- `src/features/restaurantCampaigns/campaignDraftValidation.ts`
- `src/features/restaurantCampaigns/campaignIntent.ts`
- `src/features/restaurantCampaigns/restaurant-campaigns.css`
- `src/features/restaurantCampaigns/useCampaignFeed.ts`
- `scripts/restaurant-campaigns-contract-smoke.mjs`
- `scripts/restaurant-campaigns-browser-smoke.mjs`
- `scripts/restaurant-campaigns-fixtures.mjs`
- `scripts/restaurant-campaigns-preview.mjs`
- `docs/restaurant-campaigns-ui-messages.json`
- `docs/restaurant-campaigns-105-ui.md`

Generated SHA256 manifest: `C:/Users/mirvaleh.ibrahimli/Documents/Codex/2026-07-20/dem/work/restaurant-campaigns/frontend-manifest.json`.

The main Desktop frontend stays clean at `9c0333628ade24bbb283bf4036d9f2b4fad063c3`. The three old reservation-preselection-e2e button files match their pre-task SHA256 hashes. Backend source, UX prototypes and other worktrees were not edited.

Review component splits:

- `src/features/restaurantCampaigns/RestaurantCampaignManager.tsx`
- `src/features/restaurantCampaigns/Campaigns.tsx`

## Independent Code Review — 2026-12-16

Two P2 findings were independently reproduced and fixed. First, standalone publish/unpublish recovery did not GET the affected campaign, leaving a stale confirmation/version. Recovery now retains the attempted campaign ID even when Cancel closes the confirmation; Check only GETs the current record, retires the old confirmation and asks the manager to review current state. Browser regressions cover lost response before and after persistence and version conflict, including Cancel before Check; no blind publication POST is replayed.

Second, a legacy generic attachment could read an unattached upload before a campaign committed, then promote that campaign's private type8 image to a public file type. A real PostgreSQL expected-red test reproduced the promotion. All four DbContext SaveChanges overloads now protect actual existing-file type changes: file IDs are locked in deterministic order, campaign binding is read fresh, and the check and write share the caller transaction or a locally owned transaction. A bound image fails with the existing FileNotFoundOrAlreadyAttached code. Ordinary upload/unchanged-type metadata writes do not start this extra transaction. Tests cover both winning orders, stale generic reads and all four save overloads. No schema/API/business lifecycle change was introduced by this fix.

Named manager/public components and fixture transaction/authentication helpers were separated into their own files. Existing public/manager role, tenant, account/session, active contract, permission and post-lock authorization checks remain; campaign plus audit writes remain atomic. Creation UUID/fingerprint replay, optimistic version checks, draft-private image delivery, post-storage publication recheck and file cleanup/delete locks were reviewed. Public pages remain unpaged-profile integration plus descending-ID cursor campaign pages, not a login popup or financial/discount feature.

Independent final evidence: Release solution build0warning/0error; complete SERIAL backend 2602pass/0fail/312environment skips; isolated PostgreSQL/file/route focus93pass/0fail/0skip (10 actual campaign PG cases). These suites overlap. The real PG focus preceded import/indent-only helper cleanup; final full/build cover those helper changes too. Frontend 1770contract/auth assertions,164mock-browser assertions/22screenshots,TS/Vite/lint(typecheck),3221i18nkeys and150exact AZ/EN/RU backend/frontend handoff values passed. Existing Vite PURE/chunk warnings remain. Desktop manager and mobile RU screenshots were visually inspected; fixture imagery/content are synthetic.

Expected-red failures were kept separately (one real PG privacy race and browser recovery timeout); temporary compile errors during helper extraction were corrected before the final build. Two initially mistyped script paths did not execute tests and were rerun using the correct auth/i18n scripts. No failed/interrupted attempt is counted as a pass.

Only new owned GUID PG16 clusters on127.0.0.1:16845 were used, with per-test GUID databases; each cluster was stopped in finally and retained stopped as review evidence. No user/production DB, real storage/JWT, bank, deploy or combined real frontend/backend E2E was exercised. Serial success is not evidence for default-parallel CI stability. Unrelated AlertRelay/Properties contents were never read, changed or staged. Main Desktop frontend and old D worktree's three changes were preserved. No stage/commit/push/merge/deploy was performed; post-review human approval is required. Exact final paths/hashes are in Code Review outputs/campaign105-review-manifest.json.
