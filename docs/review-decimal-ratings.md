# Decimal Restaurant Review Ratings

## Scope

- Branch: `feat/review-decimal-ratings-ui`.
- Base: `50b4e2f2a61837c012b1768e45c2ce7944deb720`.
- Individual ratings accept 1 through 5 inclusive in exact 0.1 steps. Existing integers remain valid.
- The editor retains raw text, accepts dot/comma decimals, and rejects additional nonzero fractional digits without rounding or clamping. JSON payloads remain numeric.
- A shared stateless validator protects response parsing, persisted recovery intents and submission. IDs, counts, cursors and versions retain their existing validation.
- Keyboard/touch steppers use tenths. Fractional stars display 40%/70% of the fourth star for 3.4/3.7, alongside the localized numeric value.
- Existing review IDs, replies, reactions, moderation, visit ownership, UUID recovery and optimistic concurrency remain unchanged. Global averages remain server-authoritative.

## Verification

- TypeScript project build and Vite production build: PASS. Existing chunk-size/SignalR annotation warnings remain.
- Focused contracts: 759 PASS (435 review/API/input/storage, 19 review mappers, 196 catalog filters, 37 auth refresh races, 20 profile access, 52 request deadlines).
- Isolated components: 159 PASS, 18 screenshots.
- Built application with mock HTTP: 205 PASS, 51 screenshots.
- Additional touch-enabled 390px browser check: invalid 3,45 retains draft and makes no POST; 3,4 plus/minus returns to 3.4; submission sends one numeric 3.4 and displays the saved response.
- AZ/EN/RU catalog parity: 3439 keys; feature handoff: 107 keys per language, 321 values. Backend owner confirmed exact central-resource synchronization.
- Component/browser coverage includes 320/390/1440px, light/dark, all three languages, keyboard operation, legacy integer editing, decimal create/edit, invalid precision, unknown/reload recovery, version conflicts and scope/auth rejection.
- `git diff --check`: PASS; no staged files, commit or push.

Evidence: `Documents/Codex/2026-07-20/dem/work/review-decimal-ratings/` contains build/contract/component/browser logs, screenshots, touch capture and the SHA256 frontend manifest.

These frontend checks use synthetic fixtures and mock HTTP. They are not combined browser + real backend/PostgreSQL E2E or native-device/screen-reader certification. Backend owner runs API/SQL/migration regressions separately. No live data or provider calls were made.

## Preview And Rollout

Mock-only preview: `http://127.0.0.1:5298/__preview/customer` (also manager/admin/guest). It does not proxy production or establish real visit eligibility.

Deploy the matching frontend/backend decimal changes together and apply the reviewed backend migration through the normal release process. Old integer-only browser bundles need a refresh; a new browser against the old integer backend may reject decimal writes. No new capability/version flag is introduced here.

The previous compact-card branch and all unrelated worktrees remain separate and unchanged. No commit, push, merge, deployment or database migration was performed by this frontend task.
