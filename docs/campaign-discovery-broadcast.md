# Campaign discovery and broadcast UI

## Scope and baseline

- Checkout: `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/campaign-discovery-broadcast/E-Cafe-Frontend`.
- Branch: `feat/campaign-discovery-broadcast-ui`.
- Base/HEAD: `d9ad8d752a9e2cc8cadccbca0f4b167b5363e8ba` (updated `origin/dev`, campaign translations present).
- No backend, UX prototype, provider, permission, order, payment, stock or reservation changes.
- No commit, push, merge, deploy or production mutation.

## Implemented

The catalog uses the server's `campaigns.activeCount/latest` metadata for a media-overlay badge without changing card slots. It does not request campaigns per card. Invalid/missing metadata cannot invent a positive badge. The profile shows the localized latest campaign as a compact strip directly below its cover; stale restaurant/locale metadata is not used for the teaser.

Campaign links use `/restaurants/{restaurantId}#campaign-{campaignId}`. An eligible public target outside the first 30 records is located using the existing keyset list (`beforeId=campaignId+1`, or the first page for Int32.MaxValue). This is one bounded read, not a fabricated detail route or unbounded pagination. Normal list cursor state is unchanged. Removed/unpublished targets show an unavailable message, not private content. Target cards receive keyboard focus after the authoritative read.

Notification type 39 / `RestaurantCampaignPublished` / `CampaignPublication` routes through existing inbox actions. Numeric payload restaurant/campaign/publication IDs and publication/restaurant consistency are checked; no payload URL is trusted. Existing read, profile/session race handling, SignalR subscription and reconnect refresh remain in place. There is no new SSE connection, browser push registration or native bridge. This React repository does not implement the external native application's notification delivery.

Publishing retains the existing versioned API and recovery flow. Confirmation explains the all-eligible-customer audience, each actual republish, email/device preferences, and that editing published content does not broadcast. Success describes a saved publication and queued notifications, not confirmed delivery to everyone. Recipient selection, outbox deduplication and actual channels remain server responsibilities.

Only a verified active customer profile loads the new campaign-email preference. GET supplies the actual checkbox/version; PUT sends only `emailEnabled/expectedVersion`. No optimistic success, automatic 401 replay, or account-session side effect is added. Failed/conflicting/unknown writes retain the choice and block another write until explicit GET reconciliation. Scope changes abort old requests; a reload reads current server state.

The public unsubscribe page captures one fragment token (maximum 2048 characters) before router/auth/localization initialization and removes the fragment/query from the URL. The secret is held in memory, never persisted or placed in a request URL. Opening the page does not mutate anything. Explicit confirmation POSTs the token, requires 204 acknowledgement, supports a same-token transient retry, discards invalid/used local tokens, and does not log out or alter the currently signed-in account. Only campaign email preferences are affected; no financial/security-email controls are introduced.

## Stable API

- Existing public catalog/profile: `campaigns: { activeCount, latest: PublicCampaign|null }`.
- Existing campaign list, publish and unpublish APIs remain unchanged.
- `GET /api/v1/customers/me/campaign-email-preference` -> `{emailEnabled,version}`.
- `PUT` same path, `{emailEnabled,expectedVersion}` -> same DTO.
- `POST /api/v1/public/campaign-email/unsubscribe`, `{token}` -> 204.
- Notification payload: `{restaurantId,campaignId,publicationId}`; related ID is the publication, not campaign ID.
- Writes use `skipAuthRefresh:true`, `sessionEffects:'none'`, no-store and abort signals. Preferences use server optimistic concurrency; unsubscribe requires human confirmation.

## Verification

Final local results:

| Check | Result |
| --- | --- |
| New discovery/email/target/token contract | 165 passed |
| Existing campaign contract/recovery/translation | 301 passed |
| Catalog filter contract | 196 passed |
| Notification pagination API | 19 passed |
| Auth refresh races | 37 passed |
| Realtime token contract | 18 passed |
| New built-app browser | 130 passed; 26 screenshots |
| Notification action races | 6 passed |
| Tenant boundaries | 33 passed |
| Existing built-app campaigns | 417 passed; 65 screenshots |
| Existing catalog browser | 266 passed; 19 screenshots |
| Existing catalog visual/focus/loading | 95 passed; 8 screenshots |
| AZ/EN/RU catalog verification | 3245 matching nonempty keys; placeholder/plural checks passed |
| Typecheck/lint, Vite production build, diff check | Passed |

Contract/auth checks total 736; browser/race checks total 947. These are local synthetic/mocked-transport checks, not delivery tests. Browser checks cover built React DOM, 320/390/1440 layouts, light/dark, AZ/EN/RU, equal catalog slots, deep targets, hidden unpublished targets, locale ABA, current-profile-only settings, stale navigation responses, double clicks, 409/401, unknown applied writes, explicit reconciliation, token scrubbing, no automatic unsubscribe, invalid tokens, keyboard activation and long titles.

The first new browser runs caught a test expectation for React Router's resolved href and a missing save-label key; the latter now uses existing `ui.restaurantCampaigns.saveChanges`. The initial polish run had no listener at the older 5284 URL; the same test passed against this task's running 5290 preview. Diff check caught CRLF on two new lines in a mixed-EOL legacy type file; only those added lines were normalized. No checks were removed or guards relaxed.

The i18n audit reports 46 existing literal-text candidates in 25 other files; it reports no candidates in this feature. Vite retains existing large-chunk and SignalR annotation warnings. No combined frontend/real-backend E2E, SMTP delivery, OS push permission flow or real native-device delivery is claimed. Backend HTTP/PostgreSQL/provider-mock checks are reported separately in the Backend chat.

## Preview and artifacts

- Local mock-only server: `http://127.0.0.1:5290/` (catalog), `/restaurants/1` (profile), `/account` (email preference).
- `/campaign-email/unsubscribe#token=synthetic` demonstrates explicit-confirm flow with a nonproduction token.
- `/__preview/manager` changes only this synthetic preview's role and opens campaign management; `/__preview/customer` restores the mock customer.
- Start command: `node scripts/campaign-discovery-preview.mjs --mock`. No upstream API is configured or contacted by this server. The optional SignalR transport is not hosted by the preview; event delivery is not demonstrated there.
- Preview process at verification: PID 10384; root HTTP 200 and real loopback Chrome catalog/profile/unsubscribe render passed.
- New screenshots/results: `C:/Users/mirvaleh.ibrahimli/Documents/Codex/2026-07-20/dem/work/campaign-discovery-broadcast/screenshots/`.
- Actual server screenshot: same task directory `preview-profile.png`.
- Translation handoff: `docs/campaign-discovery-ui-messages.json`, 21 new keys / 63 exact language values; no existing key changed.
- External frozen SHA256 manifest: task directory `frontend-manifest.json`.

The 10 old session-restore files and the 3 old D button files were independently compared to their saved manifests: all unchanged. Other worktrees and the Desktop checkout were not edited. Git index remains empty; only this feature's source/tests/copy/docs/CI files are dirty.

## Independent Code Review — 2026-12-16

P2 reproduced and fixed: a queued customer campaign push could pass the generic staff fallback after the account became an eligible manager of that restaurant. The new became-staff variant produced one delivery instead of zero before the fix (1 fail / 7 pass). CampaignPublication payloads now require an actual active Customer plus exact recipient/current-publication/restaurant membership before any staff fallback; other existing push workflows retain their prior rules. The final focus/full suites cover the regression, while valid customer delivery remains allowed. No live Expo or SMTP call was made.

Named DTOs, EF configurations, publication snapshot, email message and test clock were split into matching files; the preference editor component was separated from its role gate. Two previously untracked aggregate files were replaced, so the final review scope is52backend+35frontend paths. Namespaces, JSON contracts and EF model are unchanged. No unnecessary service layer or pattern was added.

Reviewed publication+audit atomicity, actual transition/no-op/republish/version handling, immutable text snapshots, historical-login/session and ID cutoff, bounded cursor fanout with SKIP LOCKED, recipient uniqueness, independent SMTP batching and lease ownership, current eligibility checks, purpose-specific disable-only unsubscribe tokens, no GET mutation, early token scrubbing and explicit confirmation, preferences unknown-result/ABA/auth guards, bounded discovery/deep-target reads, locale fallbacks and live tenant boundaries.

Final independent verification: Release solution0warnings/0errors; complete SERIAL backend2652pass/0fail/322environment skips. PG/campaign/catalog/routes focus181pass/0fail/0skip, including21actual PostgreSQL cases. These suites overlap. New owned GUID PG16 cluster used loopback16907 (checked against Windows excluded ports), per-test GUID databases, and was stopped in finally. The PG focus preceded import/comment-only cleanup; final full/build include that cleanup. No runtime behavior changed after the passing PG focus.

Frontend fresh TypeScript/Vite/lint(typecheck),736contract/auth checks,947browser/race checks and3245i18nkeys passed. Browser totals:130new+417campaign+266catalog+95polish+6notification races+33tenant boundaries;118screenshots across the screenshot suites. All63new UI language values match the backend exactly. Existing PURE/chunk warnings remain. Desktop profile teaser, mobile preference reconciliation and RU unsubscribe screenshots were opened. A missing first screenshot path was corrected without changing test evidence.

The first PG runner setup did not execute tests because its helper creation failed; after correction and an elevated read-only port inventory, the recorded real run passed. The first legacy notification race launch lacked an executable path; it was rerun against installed Chrome with unchanged test logic and no repository test modification. Failed setup/expected-red attempts are not counted as passes. All completed final checks pass; only optional external-environment tests skip in the full backend suite. Default-parallel CI was not established.

SMTP acknowledgement and DB persistence remain non-atomic: a crash after provider acceptance can repeat an email. No exactly-once external delivery is claimed. SMTP/Expo are mocks; no combined real browser/backend/provider/native OS E2E or production auth/storage proof. Inbox and email loops have independent scopes/queues; no claim is made about an external provider's delivery SLA. No credentials, live recipients, app database migrations or real messages were touched. Migration leaves legacy published campaigns without publications, so deployment alone does not retro-broadcast.

Exact final source/status/SHA256, removed-untracked aggregate list, test/log/asset hashes and preserved worktree hashes are in Code Review outputs/campaign-broadcast-review-manifest.json; report campaign-broadcast-review.md. Old session-restore10files and D3files plus prior campaign worktrees/Desktop frontend are protected. AlertRelay/Properties contents were never read, changed or staged. Indices remain empty; no stage/commit/push/merge/deploy. Separate post-review human approval is pending.
