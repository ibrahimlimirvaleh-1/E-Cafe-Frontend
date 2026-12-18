# Profile Review Manager Actions

## Scope

Human-approved `ecafe-profile-manager-review-actions-v1` is implemented on `feat/profile-review-manager-actions`, based on `e4ac146` (the merged V5 customer dialogs). Previous worktrees, customer V5 star behavior and unrelated local changes are preserved.

The normal restaurant profile now contains one review list. Authorized own-restaurant managers get response/report actions beneath each card. The former split list/editor workspace is no longer the primary flow. Its existing guarded route redirects to the same restaurant profile, preserving a valid review target; the sidebar points to the profile reviews anchor. The old authorization guard remains in place before redirection.

## Behavior And Safety

- Public review reads and authorized manager metadata are separate bounded pages. Private read failure leaves public reviews visible and disables staff actions. No per-card initialization fetch and no private metadata in public DTOs, profile summary or public cache.
- Verified selected Manager3, own restaurant and EditRestaurantInfo remain required through the existing scope helper and server API. Guest/customer/foreign-manager/owner/platform-admin profiles do not mount manager controls or request manager metadata. No generic admin-role permission expansion.
- One shared existing `useReviewOperation` owns the restaurant-scoped UUID/recovery intent across cards. Target/action/request refs also prevent same-event target switching or duplicate submits while metadata or a mutation is pending.
- Responses use a required compact inline form; edits retain the same review/reply version policy. Delete confirmation removes only the restaurant response. Review rating, likes and customer review identity remain unchanged.
- `canReply=false` removes response edit/delete affordances; reporting remains independent. Fresh target metadata is checked on action entry. A reply conflict keeps the draft for explicit latest-version comparison/acceptance, which does not itself write.
- Reports use a scoped private dialog with short name/rating context, required reason and privacy notice. Only receipt plus readback produces confirmation. Reporting does not automatically hide a review.
- Unknown reports can close/reopen or reload with the exact original UUID/body. Per-card recovery remains available; no blind new operation or automatic POST. Unknown inline mutations retain their locked form until reconciliation.
- Hidden/missing targets lose their card/editor/private reason DOM and expose only generic scoped recovery. Role/restaurant changes abort old reads and remove prior private DOM. Late responses do not reopen old editors.
- Reply entry/cancel and report dialog focus/return, native dialog inertness/Tab/Escape handling, 44px actions, disabled states, long translations and narrow layouts are covered. V5 native decimal stars remain 1..5/0.1 with one SVG per star and no hover preview.

No API route, DTO, permission, schema, rating policy, moderation policy, financial rule or backend business service changed. Existing strict API parsers, versioned payloads, receipts and no-refresh mutation options are reused.

## Verification

- TypeScript and Vite production build PASS. Existing SignalR annotation and bundle-size warnings remain; repository lint is TypeScript, not a separate ESLint claim.
- Final post-review built-app mock HTTP suite: 454 PASS, 81 screenshots (incoming implementation suite: 436 PASS). Initial unchanged-scenario baseline was 267; these are not added together.
- Existing V5 isolated components: 165 PASS, 18 screenshots.
- Review API/input/storage/role/receipt contracts: 435 PASS; auth races: 37 PASS; rating mapper contracts: 19 PASS.
- AZ/EN/RU catalogs: 3455 matching nonempty keys with matching placeholders. Feature handoff: 123 keys per language / 369 values.
- Desktop, 320/390px, light/dark, AZ/EN/RU, long text, customer 200% CSS zoom, reduced motion, native keyboard/touch, reply CRUD, single-flight cross-card submit, independent report permission, private denial, unknown/reload/same-body retry, conflicts, fresh canReply revocation, hidden-target recovery and foreign-restaurant late-read isolation are covered.
- Actual loopback mock preview rendered successfully; legacy redirect, single review card, inline draft and report dialog verified without mutation. HTTP 200.
- An initial new-test assertion used exact paragraph text despite an embedded retry button; the selector was corrected to the actual alert. The final full suite passed. No production fallback was introduced for that fixture issue.

Evidence: `Documents/Codex/2026-07-20/dem/work/profile-review-manager-actions/` contains logs, browser/component images, preview images, verification script and exact manifests. These are synthetic HTTP/client tests, not combined real backend/PostgreSQL browser E2E, native hardware or screen-reader certification. No production review/report was submitted.

## Localization And Dependency

Ten new keys are recorded in `docs/restaurant-reviews-ui-messages.json` and all three frontend catalogs: replyEditorTitle, publicReplyHint, deleteReplyHint, reportPrivate, sendReport, reportSaved, reportNoHide, resumeReport, managementReadFailed, reportAction. The previous 113 keys are unchanged; no deletions.

With explicit human permission, the Backend chat synchronized the exact 123-key handoff into the central resource and ran 107 focused localization/catalog/decimal HTTP tests plus a clean Release build. Its two-file manifest and report are in the evidence directory. The backend branch `feat/profile-review-manager-localization` is based on the already reviewed V5 localization commit `3904c85`; that V5 parent was not yet merged into backend dev at its audit. Respect that dependency in later integration. No merge/cherry-pick/new commit was performed for this task. Existing published admin translation overrides/history remain intentional and are not rewritten automatically.

## Preview And State

- Mock-only manager preview: `http://127.0.0.1:5302/__preview/manager` (customer/guest/admin entry points also available). It has no production API proxy.
- Frontend and backend changes remain uncommitted and unstaged. Local Code Review is complete; no push, merge or deployment has been performed or authorized by the review.
- No old decimal/INT issue is reopened: this task changes placement/presentation and reuses the working decimal API contract.

## Code Review Follow-up

- Corrected P2 read ordering: a held old per-card inspection could overwrite a newer canReply=false refresh and reopen the reply editor. inspect/refresh now share a monotonically increasing read epoch; a refresh aborts the older target request and discards superseded results/errors.
- Fresh private metadata reconciliation keeps the draft read-only until it completes. A synthetic form submit cannot bypass that barrier. The private report draft is retained and reporting remains independent from reply ownership.
- New held-response regressions failed before the relevant fixes and pass in the final 454-check browser suite. No API, server authorization or useReviewOperation UUID/payload semantics changed.
- Independent review verification: 107 backend focused tests (0 fail/skip), 435 frontend contracts, 37 auth races, 19 mappers, 165 V5 component checks/18 screenshots, 3455-key i18n verification and TypeScript/Vite passed. Existing SignalR annotation and bundle-size warnings remain.
- The actual frontend catalog-module probe passed 1495 assertions: 123 keys/369 exact paired values, fresh and updated cache, local fallback and published override policy. Strict source JSON comparison confirmed ten additions, zero edits/deletions and all 113 prior keys unchanged.
- Backend branch dependency remains the reviewed/pushed V5 parent 3904c85, which was not in origin/dev at the read-only verification. No integration or branch rewrite was performed. Live published catalog/custom overrides and combined real backend/DB browser behavior were not verified by these synthetic tests.
