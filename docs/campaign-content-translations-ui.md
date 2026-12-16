# Campaign Content Translations - Frontend

## Frozen Source

- Checkout: `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/campaign-content-translations/E-Cafe-Frontend`.
- Branch: `feat/campaign-content-translations-ui`.
- Base/HEAD: `60071dc532123cdc030b617cb5be493ab2d10d44` (updated dev including campaign save/upload fix).
- User-authorized scope: required AZ base title/body, optional manually entered EN/RU title/body, per-field base fallback. No automatic translation.
- No new campaign discovery badge/feed/popup/notification, permissions, upload variants, scheduler, payment or reservation behavior.
- No commit, push, merge, deploy, production auth/upload/campaign request, backend or UX source edit.

## Implementation

The manager form uses the existing content-translation visual convention with campaign-local accessible AZ/EN/RU tabs. The existing generic editor's name-required rule is not applied: a translated title or body may independently be empty. AZ remains the required base, and EN/RU text remains in the draft when changing tabs. Arrow keys/Home/End, roving tab focus, labelled panels and 44px targets are supported. All tabs respect the existing busy/blocked guard. Invalid text activates and focuses the correct language/field before any HTTP write.

Preview follows the selected content tab and falls back separately for an empty translated title/body. This is local preview only; public content is the authoritative server-localized title/body returned for the existing Accept-Language header. No client-side translation map or raw private translation data is exposed on public cards. Existing public locale-keyed components reset pagination and abort prior locale requests, including EN/RU/EN ABA. Manager data is always raw AZ base plus EN/RU extras, independent of interface language.

The image stays shared across all languages. Existing full-image containment, private blob handling, `/file/upload`, no-blind-auth-replay settings and role/restaurant/session guards remain intact.

## Stable API Contract

Existing routes, statuses and pagination remain unchanged. Create/PUT add optional `translations: [{languageCode:'en'|'ru',title:string|null,body:string|null}]`. Missing/null on edit preserves extras; explicit [] clears all extras; an explicit array fully replaces extras. The UI loads the complete set before editing and sends that complete desired set, so editing AZ does not silently discard translations. Each field retains the existing 120/600 limit. Closed language codes, duplicates, invalid/control text and malformed entries are rejected by the adapter.

Manager responses now require `translations` and page limits require `translationLanguages:['az','en','ru']` plus `defaultLanguageCode:'az'`. Missing/unsupported manager metadata surfaces an error instead of advertising unsupported controls. This editor expects the new backend contract; it does not fabricate translation support for an old server. Public response shape is unchanged.

Translation canonicalization is shared by draft validation and request preparation: trim, normalize blank values, remove empty rows, and sort EN/RU deterministically. Existing sessionStorage v1 intents without translations are read and retried without adding/replacing their body fields or UUID. New intents retain the normalized complete translations through reload, unknown result and explicit same-request retry. A translated create acknowledgement that omits the requested translations is not shown as successful; the original intent remains recoverable. Lookup can restore current server state without creating another campaign.

Every translation edit uses the existing campaign version. A conflict preserves the local unsent text until the user explicitly loads the current server version. No independent translation endpoint, revision workflow or permission is invented.

## Final Verification

- TypeScript/Vite build PASS; `npm run lint` (TypeScript) PASS. Existing SignalR annotation/bundle-size warnings remain.
- Campaign contract suite: 301 assertions PASS.
- Campaign browser suite: 417 assertions PASS, 65 screenshots. Actual built frontend with mocked API.
- i18n verify: 3224 matching nonempty AZ/EN/RU keys, placeholder and plural checks PASS.
- Existing auth refresh race suite: 37 cases PASS.
- Existing realtime token contracts: 18 PASS.
- Git diff whitespace check PASS; index empty.

New coverage includes independent EN-title/RU-body fallback, optional fields and bounds/control characters, tab keyboard/focus and locked state, normalized full replacement/clear/preserve semantics, raw manager AZ data under an English interface, translated unknown-create recovery, same UUID/body after reload, missing translation acknowledgement, a real legacy journal without translations, image+translation recovery without reupload, late scoped create, translation version conflict and EN/RU/EN stale-read ABA with pagination reset. Existing role, upload 401/403/network, publication, full-image, escaped content, text-only and missing-image cases are retained.

Screenshots include translation editor desktop/light and 320px/dark, public partial fallbacks and the existing AZ/EN/RU 320/390/1440 light/dark matrix. Existing 720 CSS-pixel long-content reflow emulation remains; it is not a physical browser-chrome zoom test.

Proof boundary: frontend API integration uses the agreed contract, but these browser tests are synthetic/mock-backed. No combined real frontend/backend/PostgreSQL E2E is claimed. Backend MVC/SQL/transaction tests are owned and reported separately by the backend chat.

## Text Handoff

`docs/restaurant-campaigns-ui-messages.json` now contains 53 keys per language (159 values). Existing 51 keys are unchanged; the only additions are:

- `ui.restaurantCampaigns.optionalTranslation`: AZ `İstəyə bağlı tərcümə`; EN `Optional translation`; RU `Необязательный перевод`.
- `ui.restaurantCampaigns.translationInvalid`: AZ `Mətni yoxlayın. Maksimum {{count}} simvol daxil edin.`; EN `Check the text. Enter no more than {{count}} characters.`; RU `Проверьте текст. Максимум символов: {{count}}.`

Full handoff path: `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/campaign-content-translations/E-Cafe-Frontend/docs/restaurant-campaigns-ui-messages.json`.

Backend has independently synchronized these values; final manifest records a read-only exact comparison.

## Preview and Evidence

Local mock only, no upstream API:

- Manager: `http://127.0.0.1:5289/__preview/manager`.
- Public: `http://127.0.0.1:5289/restaurants/1`.
- PID at verification: `17624`; root HTTP 200.
- Actual running preview verified with Playwright: manager AZ raw text and EN text are independently editable; public EN title uses AZ body when EN body is missing.
- Demo text and images are local fixtures only, not production defaults.

Artifacts: `C:/Users/mirvaleh.ibrahimli/Documents/Codex/2026-07-20/dem/work/campaign-content-translations`:

- `preview-manager-en.png`
- `preview-public-en.png`
- `frontend-manifest.json` (exact task paths/SHA256 and preservation status).

Additional ignored screenshots: `dist/restaurant-campaigns/translation-en-1440-light.png`, `translation-ru-320-dark.png`, `public-en-field-fallback-390.png`, `public-ru-field-fallback-390-dark.png`.

## Task Paths and Preservation

23 task files: Campaign/CampaignDraft/CampaignFormRules/CampaignPage/CampaignRequest types, new CampaignTranslation/CampaignDraftIssue types, CampaignLanguageTabs, CampaignDraftForm, campaignTranslations/campaignDraftValidation/campaignApi, RestaurantCampaignManager, scoped campaign CSS, three frontend catalogs, translation handoff, three existing campaign test/fixture scripts plus existing preview script, and this report. Exact paths are in the generated manifest.

The uncommitted 10-file session-restore presentation worktree is preserved against its prior manifest. The main Desktop checkout, campaign-save-recovery and campaign-image-contain worktrees are untouched, as are the old reservation-preselection dirty button files. No stash/reset or unrelated source transfer was performed.

## Independent Code Review — 2026-12-16

No open blocking/actionable finding; no additional runtime refactor was needed. Reviewed the required raw AZ base, optional EN/RU per-field fallback, strict closed-language/duplicate/text validation, normalized replacement/null-preserve/empty-clear semantics and revision tombstones. Base text, translations, global campaign version and audit are protected by the existing account/restaurant lock order and transaction. Translation-only updates conflict through the existing global version; audit failure rolls back all data. Creation canonicalization binds sorted nonempty translations to the UUID while preserving the legacy empty fingerprint. Replay/by-request returns current raw manager state, not a localized edit source.

Public localized fields are SQL-projected within the existing bounded page query, without per-card queries; inactive languages fall back while manager edits retain all rows. The typed table has the expected composite PK, real language/parent FKs, revision concurrency token and restaurant soft-delete filter. Migration Up copies existing base content without overwriting it; Down drops additional translations but preserves base campaigns. The generic content editor enum/API was not extended with campaign access. Manager permissions, private shared-image behavior and manual publication remain unchanged.

The frontend requires the declared backend language metadata and raw translations, validates optional fields separately, preserves draft language tabs and sends the full intended replacement set. Old v1 intents keep their original UUID/body without injected translation fields; unknown translated/image requests recover without blind new UUID/POST/upload. Mismatching translated acknowledgements fail closed. Locale/auth/scope/ABA, pagination reset, escaped content and disabled-tab behavior were reviewed. This is only the approved text-translation package, with no discovery badge, teaser, following or broadcast feature.

Independent final checks: Release solution0warning/0error; complete SERIAL backend 2629pass/0fail/315environment skips (2944total); isolated PG/model/campaign focus100pass/0fail/0skip, including13real campaign PG tests and4model tests. Suites overlap. Real SQL fallback, concurrent same-request create/edit, audit rollback and migration backfill/Up/Down/model consistency passed on a new owned GUID PG16 cluster at127.0.0.1:16903, stopped in finally; no user/live DB was used. No schema was applied to an application database.

Frontend fresh TypeScript/Vite/lint(typecheck),301campaign contracts+37auth races+18realtime contracts,417mock-browser assertions/65screenshots and3224i18nkeys passed;159exact backend/frontend/handoff values match. Existing PURE/chunk warnings remain. Mobile RU editor and public EN partial fallback screenshots were opened. All completed independent tests have0fail; only the full backend's optional external-environment cases skip. Serial success does not establish default-parallel CI stability. Frontend API is mocked; no combined real frontend/backend E2E, production JWT/storage/bank or physical screen reader proof is claimed.

The source-owner's earlier closed-five-type model test failure was fixed before handoff; it is historical evidence, not a failure hidden from our final run. Snapshot diff is51additions/0deletions with original mixed EOL preserved. Deployment order must account for the editor requiring new backend metadata; no deployment was performed. Rollback drops EN/RU rows and cannot retain those extra translations without a separate data backup; required base text remains.

The47reviewed task paths (24backend+23frontend) and source/log/asset hashes are frozen in Code Review outputs/campaign-content-review-manifest.json. Protected session-restore10files, oldD3files, earlier image/save worktrees and Desktop frontend were preserved; AlertRelay/Properties contents were never read. No stage/commit/push/merge/deploy. Post-review human approval is required; the next discovery/notification feature remains deferred.
