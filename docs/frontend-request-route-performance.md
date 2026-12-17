# Frontend Request and Route Performance

## Scope and Source

- Branch: `fix/frontend-request-route-performance`.
- Base/HEAD: `93a7e1009578d7649792a1ec5a150e54dd6f2db8` (origin/dev at task start).
- Checkout: `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/frontend-request-route-performance/E-Cafe-Frontend`.
- No backend, database, provider, deployment, commit, push, or production mutation.
- Desktop frontend remains on its prior clean branch. The ten protected session-restore files and three old D/button files match their prior SHA256 manifests.

## F1: Bounded Transport

`httpClient` and protected blob requests now bound the complete operation, including body reading and a permitted refresh/retry. Defaults: reads 30 seconds, writes 60 seconds, FormData uploads 120 seconds; validated caller overrides support up to 300 seconds. Cancellation and deadline are distinct. A timeout becomes an ApiError with status 0, not a false 401 or server rejection. It does not abort the caller's lifetime signal, automatically replay a write, generate a UUID, or prove whether a write committed.

Shared refresh has its own 15-second bound, including cookie-lock acquisition. One waiter can cancel without aborting other waiters' shared refresh. The singleflight pointer clears after deadline; later attempts are possible. Late headers/body cannot replace tokens or expire a newer login. An acquired cookie lock follows the physical refresh promise even if a test transport ignores abort, preserving serialization. Browser-applied Set-Cookie cannot be rolled back by JavaScript; this does not claim otherwise. Native fetch abort/body cancellation and existing auth revision checks remain required.

The existing holiday admin deadline/policy is preserved. Its configurable override is also passed to the shared transport so a configured longer holiday read is not silently capped at the generic read limit.

`useAsyncData` now supplies an effect-owned AbortSignal and aborts it on cleanup. A structural inventory found 80 external callsites plus the internal keyed-hook adapter across 39 files. Three profile loaders and that adapter accept the signal. The other 77 existing zero-argument loaders retain their mounted-result guards and finite shared transport deadlines, but do NOT yet cancel their transport immediately on unmount. All audited loaders are reads/metadata; mutations were not moved into effects. This incremental migration is a remaining F1 limitation, not a claim of universal unmount cancellation.

## F2: Route Chunks

54 previously eager page components were converted to guarded lazy route loading. The existing lazy holiday entry also uses the same boundary (55 wrappers total). Auth pages, the catalog entry and not-found view stay eager; layout, role, tenant, permission and session guards are unchanged and run before protected page mounting.

A scoped Suspense state and chunk-only boundary provide manual retry/reload, with a finite 30-second module wait. Business render errors are not swallowed by the chunk boundary. There is no automatic reload or business action replay. Dynamic imports cannot be physically aborted; browsers may cache a failed module, so explicit page reload remains available.

Same command/environment (`npm run build -- --manifest`, `/api/v1`, public origin `http://127.0.0.1:5293`, fail-closed proxy `http://127.0.0.1:9`):

| Initial Static JS | Before | After |
| --- | ---: | ---: |
| Bytes | 2,341,495 | 1,519,048 |
| Gzip bytes | 583,793 | 382,514 |

Gzip decreases 34.48%. Measurement follows entry and recursive static imports only, not the sum of all dynamic chunks. The main chunk still exceeds Vite's 500 kB warning threshold; this is not a claim of a fully minimized bundle or measured production latency improvement. Existing SignalR annotation warnings remain.

## F3: Profile Reads

The required public detail and active table panel load initially; the menu waits for its first visit. Returning to a visited panel reuses its current component-scoped result. Individual retries do not refetch successful sibling reads. There is no new cross-user/global cache or backend contract.

The content lifetime is keyed by restaurant, locale and auth/profile scope, with effect cancellation for all three reads. Scope changes clear old panel data and category state; the selected panel is retained across locale changes for the same restaurant. Detail/table/menu reads are strict: required failures are not replaced by demo restaurants or silently successful empty responses. Unloaded counts are unknown rather than fake zero. Guest access, campaigns, reservation-date links, photo dialog and staff/customer differences remain intact.

This reduces the three profile/detail-table-menu requests to two on initial table view. Campaign feeds and existing auth/localization requests are separate and are not hidden in that count. Backend graph/projection optimization belongs to its separate task.

## Verification

- TypeScript/Vite production builds and lint/typecheck pass.
- i18n: 3,327 matching nonempty AZ/EN/RU keys with placeholder parity.
- 15 contract/VM suites pass, reporting 3,207 checks in total; this includes 52 new deadline/body/unknown-write/caller-abort/refresh/late-response/cookie-lock assertions.
- Built-app performance browser: 28 checks, four targeted screenshots; panel request counts, back/reload, locale ABA, strict read retry, chunk 404/manual reload and guard-before-chunk are covered.
- Existing browser suites pass: cross-tab logout 46, tenant boundaries 33, realtime SDK 12, initial reservation selection 204, arrival offer 554, conversion 516, stock 390, refund 573, campaign discovery 130, holiday 296, campaign management 424. These counts are each script's own assertions/scenarios, not additional end-to-end business transactions.
- Existing profile layout suite passes: AZ/EN/RU, guest/customer/active-manager, six viewports, dark mode, working hours, photo focus/Escape, menu and reservation link.
- A real built campaign form with a held POST reaches the 60-second deadline, keeps its original UUID/draft locked as unknown, and recovers the later synthetic saved result by GET without another POST.
- The broad browser pass used the first transport/chunk candidate. Removing a temporary public-profile auth-ready gate was the last production change; the final measured build was then covered by the complete profile layout suite, 28 performance checks, 516 conversion checks and all 15 contract suites. No unrelated auth behavior was changed to satisfy an obsolete fixture.

Harness corrections are retained explicitly: standard AbortController APIs were added to VM fixtures; a document navigation was excluded from API counts; chunk failure stays failed through both preload/import until explicit recovery; locale init no longer overwrites the persisted language on reload; fixed 350 ms conversion readiness was replaced by bounded observed-request waiting. The older profile fixture now supplies a valid active manager profile and current empty campaign page, and checks the actual next campaign section rather than assuming tables immediately follow the hero. No business assertions were removed to hide failures.

All business HTTP/WS/provider responses in frontend QA are synthetic. Cross-tab tests use local cookie/storage behavior; they do not contact production. No real combined backend/PostgreSQL/payment/provider E2E, live load test, or production speed measurement was performed here. No environment tests are silently counted as passing.

## Handoff and Preview

- Preview: `http://127.0.0.1:5293/`, loopback mock-only server, PID 4808 at verification. Root and `/restaurants/1` return HTTP 200 and render actual built React UI. `/__preview/customer` selects only the synthetic preview actor. Desktop real-API proxy/server is untouched.
- New text handoff: `docs/frontend-performance-ui-messages.json`, eight keys/24 values, no existing text edits. Backend owner can sync this into its central catalog; no backend files were edited here.
- External proofs: `C:/Users/mirvaleh.ibrahimli/Documents/Codex/2026-07-20/dem/work/frontend-request-route-performance/` contains baseline/after measurements, loader audit, contract and browser logs, final manifest, preview proof and screenshots.
- The final portable QA build uses a relative public image origin so the same dist can run under local fixture origins. The measured before/after pair uses the identical explicit 5293 origin and is recorded separately.
- Source changes remain unstaged and uncommitted. Old worktrees, local environment files and unrelated processes are preserved.

## Post-Review Frontend Fix

The reviewed package originally contained 27 frontend task files (plus the separate backend package). The frontend follow-up changes only `src/shared/routing/lazyRoute.tsx`, its existing browser test, this report, and the added `src/shared/routing/ChunkBoundary.tsx`: 28 task files in total. The other 24 original frontend files retain their frozen hashes. The original `frontend-manifest.json` remains the pre-fix snapshot; `frontend-review-fix-manifest.json` records the exact follow-up delta and final hashes.

`ChunkBoundary` and its hook-based failure surface were moved together into the class-named file. Loading remains in the lazy wrapper. No timeout, route, guard, retry, reload, permission, or business behavior was changed. Additional focused assertions verify unchanged children, identity-preserving propagation of non-chunk render errors, chunk-only recovery, and manual retry without a business POST. The test-only esbuild bundle uses the same automatic JSX mode as the Vite application.

Post-fix verification: TypeScript/Vite build, lint/typecheck, 3,327-key i18n parity and all 15 contract suites/3,207 checks pass. The focused built-app suite now reports 32 checks and four screenshots; conversion reports 516 checks; campaign management reports 424 checks. Logs use the `review-fix-` prefix. Existing large-main-chunk and SignalR annotation build warnings remain; no new broad performance claim is made by this file extraction.

The eight frontend translation keys/24 values are byte-identical to the reviewed handoff. Backend central-catalog synchronization and the outbox fix belong to the backend owner; no backend source was edited or backend test result inferred here. The 77-loader limitation above is unchanged and explicitly outside this follow-up.

The existing mock-only preview process (PID 4808) serves the rebuilt app on 5293. Root/profile HTTP 200 and actual React rendering were verified. Served entry `/assets/index-BpmPgqGo.js` matches the local dist byte-for-byte (1,519,027 bytes; SHA256 `65b259985c298c1a97918b2f4706f3ade4c8deb3d2fc318a0ac8f1eef1bbe44b`). This is the portable QA build, not a new same-env before/after performance measurement. No other process was stopped or replaced. No stage/commit/push/merge/deploy or live mutation.
