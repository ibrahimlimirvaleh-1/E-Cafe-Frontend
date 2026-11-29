# Realtime Session Revocation UI

Branch: `security/realtime-session-revocation-ui`, based on `origin/dev` at `54a7a0d`.
Worktree: `frontend-realtime-session-revocation`. Earlier worktrees and ignored environment files are untouched.

## Tasks

- [x] Inspect existing auth revision, epoch, profile selection, HTTP refresh and SignalR retry behavior.
- [x] Validate the current session immediately on reconnecting, terminal close/offline, and failed initial/retry start.
- [x] Coalesce passive validation for the same owner/epoch/profile/request; preserve stronger access-change reconciliation and stale-result guards.
- [x] Run focused mocked regression scenarios and existing auth/profile/tenant/account-deletion regressions.
- [x] Type-check, production build and final diff audit.

## Behavior

The shared AuthProvider calls the existing profile validation on transport loss without waiting for the 10-second reconnect or 60-second poll. Simultaneous compatible reconnect/focus/poll/online checks join current work rather than issuing overlapping profile requests. If a request started before transport loss, one fresh validation follows it serially: an earlier authorized healthy response cannot mask a later revocation. Duplicate loss/retry callbacks share that serialized check. Explicit role/restaurant changes can still supersede earlier work, preserving their existing refresh and scope-reset semantics.

No close reason is treated as proof of logout. The existing HTTP client refreshes expired JWTs and terminates only on authoritative invalid-session/inactive-account/inactive-staff responses. Network and 503 failures retain the current session for later online/reconnect retry. Existing epoch, request-ID, auth revision and connection-disposal checks prevent an old session or profile response from changing a new login or profile. An older promise's finalizer only clears its own in-flight entry.

Authenticated profile reconciliation now retains the HTTP refresh helper's default expiry notification. Thus a profile response followed by authoritative refresh revocation clears the UI as well as local tokens; cookie-only bootstrap still suppresses its own initial failure notification as before.

Hub event names, payloads, retry delays, authorization semantics and UI styling are unchanged. There is no full-page reload, new polling loop or new localized text. The browser fixture uses the real AuthProvider, HTTP client and SignalR library under StrictMode, with all HTTP and WebSocket requests mocked at `http://ecafe.test`. It does not use a production proxy.

Publication update (November 29, 2026): the user authorized committing and pushing only the three files listed below to `security/realtime-session-revocation-ui`. Dev merge, deployment, APK generation and live mutation remain unauthorized. The earlier index-empty note below records the implementation-phase verification.

## Files

- `src/shared/auth/AuthContext.tsx`: immediate loss/start-failure reconciliation, compatible single-flight checks, serialized post-loss validation and refresh-expiry notification.
- `scripts/realtime-session-revocation-smoke.mjs`: standalone esbuild/Playwright harness using the real AuthProvider, HTTP client and SignalR library under React StrictMode. No test hooks are shipped in application code.
- This report. No API payload, localization key, CSS, workflow or backend changes.

## Final Verification

213 distinct scenarios passed (repeat runs are not added to this total):

- 27 new realtime revocation browser cases: roles 1-6; eventless terminal and raw transport close; active JWT refresh/reconnect; inactive account and staff 401/403; network/offline/503 retention and recovery; authoritative refresh denial after a healthy profile; duplicate focus/poll/online/retry callbacks; serialized pre-close response; forced-event finalizer ownership; profile ABA and different/same-user relogin; independent-device notification delivery.
- 46 existing staff/profile deactivation browser cases.
- 51 existing customer account-deletion browser cases, including early realtime/logout and stale-session responses.
- 33 existing tenant-boundary browser cases.
- 36 deterministic HTTP refresh/auth-revision cases.
- 20 access-profile rules.

TypeScript, Vite production build, all 2,484 matching AZ/EN/RU catalog keys and `git diff --check` passed. Existing SignalR PURE-annotation and bundle-size warnings remain unchanged. The Git index is empty and the earlier fingerprint worktree is clean.

Browser tests intercept all HTTP/WS, use no live account or production proxy, and passed the existing AZ/EN/RU mobile/desktop light/dark checks. Representative ignored screenshots from the built application: `dist/profile-deactivation-en-320-dark.png`, `dist/profile-deactivation-en-1440-light.png`, `dist/staff-required-login-az-320-dark.png`.

The new focused suite runs with `node scripts/realtime-session-revocation-smoke.mjs` after setting `PLAYWRIGHT_MODULE`/`CHROME_PATH` when not on the default runtime path. Backend real-WebSocket/PostgreSQL integration is tested by the backend task, not claimed by this mocked frontend suite. During a genuine network outage the UI cannot establish revocation until authoritative validation becomes reachable; it intentionally does not infer logout from transport failure alone.
