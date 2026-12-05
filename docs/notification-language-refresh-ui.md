# Notification Language Refresh

## Scope

- Branch: `fix/notification-language-refresh`.
- Worktree: `C:/Users/mirvaleh.ibrahimli/Documents/Codex/2026-07-20/dem/frontend-notification-language-refresh`.
- Base: refreshed `origin/dev`, `fd905fc`.
- Bug shown in the user's recording: changing the language updates the page/navigation but leaves the header's notification contents in the previous language until a document reload.
- The user subsequently authorized committing and pushing this three-file fix to `fix/notification-language-refresh`. Merge, deploy, production login and mutation remain excluded. Existing worktrees and their pending changes are untouched.

## Cause And Fix

`NotificationBell` rendered translation calls without subscribing to language changes. Its server-data loader depended only on authentication/profile, although notification title/message are already localized by the API through `Accept-Language`.

- Subscribe to i18n changes and include the current language in the notification loader's dependencies.
- Abort/invalidate old-language requests using the existing request ownership and cleanup mechanism; tag loaded contents with their language so old titles cannot flash while loading.
- Preserve the current unread badge and pending read operations across a language refresh. Do not reload the document, remount the menu for a language change or reset notification page selection.
- Retain authorization denials until the actual profile/session changes. A language change is not a new authorization scope; the existing keyed wrapper still handles tenant/auth isolation.
- Keep server-localized contents authoritative. Free-form user text is not translated or rewritten by the client. API routes/contracts, backend files, CSS/design and language preference persistence are unchanged.

The full notifications page already includes language in its request key and required no production-code change; its behavior is covered by the same browser tests.

## Validation

- A new browser regression failed on the unchanged base: the page reached EN while the menu never received EN contents within the test timeout.
- Production build/typecheck passed; only existing SignalR annotation and bundle-size warnings remain.
- Notification pagination API: 19 checks passed.
- i18n: 2623 matching AZ/EN/RU keys and placeholders.
- Notification action races: 6 scenarios passed.
- Expanded notification browser suite: 37 scenarios passed, including 13 new language-change/recovery/ownership scenarios and 24 existing pagination regressions.
- Tenant/access boundary browser suite: 33 scenarios passed, including profile switches, revoked access, pending read/read-all, and Customer/Admin mixed-restaurant notifications.
- Expanded browser suite covers all six roles, AZ/EN/RU changes without reload, bounded six-item preview, 500/offline retry, stale old-language success/403, language ABA, unchanged unread badge, page-two preservation, pending read-all, revoked tenant guard/recovery, and existing pagination/auth/profile regressions.
- All HTTP/WebSocket responses in these browser checks are fake intercepted fixtures. No production requests or real order/account operations are performed.
- Screenshot patterns (ignored): `dist/notifications-language-{az,en,ru}-{320,1440}-{light,dark}.png`.

## Local Preview

- Vite: `http://127.0.0.1:5249/`, bound only to loopback. API proxy and public API origin explicitly target unused loopback port 9; no production `.env.local` was copied. The app requires a separately configured local API for live-account use.
- Safe mock result image: `http://127.0.0.1:5249/dist/notifications-language-en-1440-light.png`. Both root and this image returned HTTP 200.
- No source changes outside `NotificationBell.tsx`; tests are in `scripts/notifications-pagination-smoke.mjs`, with this document completing the three-file change. The index was empty before the subsequent commit/push authorization; no deployment is included.
