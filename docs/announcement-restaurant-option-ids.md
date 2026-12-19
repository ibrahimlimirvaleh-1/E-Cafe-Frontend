# Announcement restaurant IDs

## Scope and Base

Branch `fix/announcement-restaurant-option-ids`, based on fresh `origin/dev` at `3ea9e4ceb2347caa5017f0eb515823512ff4a3d0`. The previous announcement feature commit `4add7aa92814feb839943a00515747cab351f600` is an ancestor of this base (PR #259 was already merged). The pushed feature checkout and Desktop/holiday/likes worktrees were left unchanged.

Only the platform announcement restaurant selector changes. Every real option, including a selected record fetched by ID outside the current page, displays `Name (#ID)`. Its value remains the authoritative numeric API ID. A selected positive ID also uses the existing localized `restaurantReference` text as a small readonly caption, linked through `aria-describedby`, so a long native-select name cannot conceal the ID on mobile. Global/null has no ID or caption; unavailable-selection fallback and error remain unchanged.

No API, backend, schema, authorization, role, translation key, public restaurant UI, other selector, link-template or input-rewriting change was made. Search, pagination, selected-record validation, same-restaurant conflict recheck, uncertain-create recovery and storage ownership are unchanged.

## Verification

- TypeScript and Vite production build passed using the currently configured bundled runtime. Existing SignalR PURE annotation and bundle-size warnings remain.
- 96 built-app synthetic HTTP browser scenarios passed: the prior 95 regression scenarios plus one focused same-name/long-name ID scenario. All use mocked HTTP, not a real backend/database.
- Exact option labels, distinct numeric values for two identically named restaurants, detail-selected ID outside the current page, ID retention through search/paging, global without fake ID 0, unchanged link input and zero writes in the ID-only scenario were checked. Existing missing-selection, stale-response, same-restaurant 409 recovery, legacy and unknown-write cases passed.
- 92 existing internal-path/audience/legacy/recovery/mock-adapter contracts passed, including malformed and mismatched ID checks. No backend suite was rerun for this label-only change.
- 38 browser screenshots include the existing AZ/EN/RU, light/dark, 1440/390/320 coverage and added 1440-light/320-dark long-name ID images. No horizontal overflow; the mobile ID caption remains visible. The two new ID screenshots were visually inspected.
- A separate real loopback preview rendered selected `LOCAL MOCK Restaurant 35 (#35)` and `Restoran #35` at desktop and mobile sizes without writes or uncaught browser errors. This verifies rendering with synthetic data only, not combined real API/E2E or native-device behavior.

## Local Preview and Evidence

Preview: `http://127.0.0.1:5305/__preview/admin`, owned hidden PID 1640, HTTP 200. This serves this worktree's actual production build with isolated synthetic in-memory fixture data, no outbound API/database/provider connection. The earlier preview on 5304 was not changed.

Evidence and task SHA256 manifest: `Documents/Codex/2026-07-20/dem/work/announcement-restaurant-option-ids/`. Relevant files include `browser.log`, `contracts.log`, `build.log`, `browser/restaurant-id-1440-light.png`, `browser/restaurant-id-320-dark.png`, `preview-1440-light.png`, `preview-320-dark.png`, and `frontend-manifest.json`.

No staging, commit, push, merge, deployment, live mutation or formal Code Review was performed. No cross-chat status message was sent after the connector required separate authorization; local implementation and verification were unaffected.
