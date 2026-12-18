# Review Star Modal V5

## Scope

- Checkout: `.codex/worktrees/review-star-rating-picker/E-Cafe-Frontend`.
- Branch: `fix/review-star-rating-picker`; base `4b83e448051ee71bbda08ad7f4eab2733cd5d0fa`.
- Continues the owned, previously paused star-picker draft; no reset, stash or unrelated branch changes.
- Implements the human-approved V5 design and V4/V3 non-superseded flow boundaries. Prototype data, engine, timers and scenario controls are not production code.

## Presentation

- A native modal dialog provides combined star/text and compact stars-only entry points. Adding text keeps the same draft and operation; existing comments are never removed by selecting the compact entry.
- Native range input supports exact 1..5 in 0.1 steps. Pointer/touch/active drag and keyboard edit the draft only. Hover changes neither the stars nor the displayed value. There is no numeric input, stepper or duplicate score/preview row.
- Each star uses one Lucide SVG figure with an instance-unique gradient. Its fractional fill stays inside that figure. Desktop stars are 52px with 2px gaps; narrow mobile uses 48px.
- The dialog has compact restaurant/visit context, optional text, privacy copy, footer actions, focus containment, Escape/close handling, focus restoration, background inertness and page-scroll restoration. Pending writes cannot be dismissed or move keyboard focus into the background.
- Public review cards are single-column, first-name only, without fabricated avatars. Own-review edit/delete actions use a compact menu. Global score/count remain server-provided.

## Preserved Contracts

Review API routes, DTOs, validation, UUID generation/storage, request recovery, versions, ownership, eligibility, moderation, reactions and manager/admin authority are unchanged. Decimal 3.4/3.7 is never converted to an integer for compatibility. Invalid persisted precision still fails shared validation.

Closing/reopening retains the draft. An unknown write remains a known pending operation; the existing result lookup is available inside and outside the dialog. No duplicate create or optimistic success is introduced. Conflicts retain score/text for explicit comparison with the latest version. Editing retains the existing review identity, hearts and manager reply.

## Verification

- TypeScript and Vite production build: PASS. Existing SignalR annotation and bundle-size warnings remain.
- Post-review built-app mock HTTP regression: 267 PASS, 54 screenshots (initial implementation suite: 246 PASS).
- Isolated controlled-component checks: 165 PASS, 18 screenshots.
- Existing review API/input/storage/privacy contracts: 435 PASS.
- Existing auth refresh races: 37 PASS; rating mapper contracts: 19 PASS.
- AZ/EN/RU catalog verification: 3445 matching nonempty keys with matching placeholders.
- Real loopback mock preview rendered at 1440px and 320px dark: PASS; unique SVG gradient IDs, five picker SVGs and exact 3.4 confirmed.
- Browser coverage includes 320/390/1440, all three languages, light/dark, 200% CSS zoom, reduced motion, keyboard and touch emulation, active drag, hover-no-change, empty/star-only submission, pending double-submit, focus cycle/restoration, 400 draft retention, conflict, unknown close/reopen, reload recovery, hidden review and scope/auth rejection.
- Initial focus-return and Tab-cycle checks failed during implementation; both were fixed and the final full browser run passed.

Evidence is outside the repository at `Documents/Codex/2026-07-20/dem/work/review-star-rating-picker/`: build/contracts/i18n/component/browser logs, screenshots, preview verification script and final SHA256 manifest. Frontend uses synthetic data/mock HTTP; this is not combined real backend/PostgreSQL E2E, native hardware or screen-reader certification. No live review was created.

## Localization Handoff

`docs/restaurant-reviews-ui-messages.json`: 113 keys per language. Six new keys: `modalTitle`, `editTitle`, `modalContext`, `rate`, `addText`, `pickHint` under `ui.restaurantReviews`. Existing `ratingHint` and `ratingRequired` copy now match star selection. There are no backend resource edits in this package; the handoff records the exact AZ/EN/RU values for central synchronization.

## Preview And Release Boundary

Mock-only preview: `http://127.0.0.1:5300/__preview/customer` (manager/admin/guest routes also remain available). It has no upstream production proxy.

The earlier 4.2 rejection diagnosis preceded the separate decimal backend integration release; it does not describe the current release state. The later integration handoff records merge `10c06edf08bbccf0db8e9ec9ed6681fe79036122`, successful deploy run `50281792383`, readiness 200 and isolated MVC/PostgreSQL decimal validation. Those results belong to the separate integration task and were not rerun as V5 review evidence. This presentation change does not implement a rating compatibility workaround or perform live review writes.

No commit, push, merge, deploy, schema/migration execution or production API mutation was performed. Previous worktrees and unrelated files remain untouched.

## Code Review Follow-up

- Corrected P2: changing the visit inside an open modal previously carried its open mode into an ineligible visit, exposing an enabled submit. Visit changes now close the old composer and restore focus to the new visit selector. Existing reviews require an explicit edit action; unrelated drafts are not sent to a different visit. Three regression contexts cover AccountOpen, ServiceNotReceived and an existing own review. The new test failed before the UI fix and passes afterwards.
- Additional scoped modal/late-write recovery probe: 8 PASS, synthetic HTTP only. Navigation removes the modal/private old-scope DOM, restores scrolling, ignores late completion and retains the original UUID/body for lookup after return.
- OPEN P2 integration gap: six new translation keys are absent from the backend central resource and two revised keys still contain numeric-entry instructions. The actual catalog module overwrites the revised local text with server/cached values; local fallback retains the six new keys. A 48-assertion AZ/EN/RU probe confirms this behavior. Synchronize the central backend catalog in an explicitly scoped follow-up; no backend files were changed here.
- TypeScript/Vite, 435 API contracts, 19 mapper checks, 37 auth races, 165 component checks/18 screenshots, and 3445-key i18n verification passed in the review. Existing SignalR annotation and large-chunk warnings remain. No combined backend/DB browser E2E or native screen-reader/device certification is claimed. No commit/push/deploy performed.
