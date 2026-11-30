# Cross-tab Logout UI

Branch: `fix/cross-tab-session-logout`, worktree `frontend-cross-tab-logout`, based on `origin/dev` at `ca5617a`.

## Cause

The logout initiator wrote a shared `ecafe.manualLogoutAt` value, but other tabs had no storage listener. That shared marker also suppressed their HTTP refresh and auth-expired handling, so server-side socket closure could leave a signed-in UI with invalid tokens until reload.

## Tasks

- [x] Inspect shared-cookie sessions, tab-local token storage and auth revision/epoch guards.
- [x] Add scoped native storage logout propagation without token sharing.
- [x] Make the manual-expiry suppression tab-local after bootstrap; retain the shared marker for new-page restore suppression.
- [x] Reject old refresh results for a locally logged-out browser session.
- [x] Keep logout completion navigation behind the existing session epoch check.
- [x] Bind server logout to the current shared-cookie browser session; stale tabs clear locally without revoking a newer cookie session.
- [x] Serialize login/register/refresh/logout cookie writes with native same-origin Web Locks where supported.
- [x] True same-context two-page regression, existing auth/profile/realtime suites, TypeScript/build and diff audit.

## Contract and Safety

`ecafe.browserLogout` contains only a schema version, event ID, user ID and the non-bearer session ID/version from the access-token claims. Neither token is broadcast or persisted. Exact owner/session/version equality clears the receiving tab immediately and invalidates its epoch/auth revision; a different account or fresh login has a different session identity and is ignored. Incomplete legacy claims only request authoritative reconciliation, not unconditional logout. Invalid, removed, superseded and unrelated storage records are ignored.

This is a browser-local logout **intent**, emitted for explicit logout/logoutAll. It is not a claim that server revocation succeeded. Existing behavior still clears the initiating tab on API failure; matching sibling tabs now follow that local intent, including without a socket or network. Other browser/device sessions do not receive this storage event. A failed logoutAll must not pretend those sessions were revoked.

Manual-logout suppression is cached per tab, reset by successful token save, and no longer follows another tab's shared marker. Active UI cannot ignore authoritative auth-expired merely because the marker exists. Refresh response parsing checks the current logout identity before saving tokens, covering a cookie restore already in flight when the native storage event arrives without a known user.

The non-credential `ecafe.browserSession` pointer records the last authenticated shared-cookie identity. A stale tab cannot publish a browser-wide manual marker or submit logout/logoutAll for another session's newer cookie. Its old refresh cannot overwrite that pointer, silently change accounts or replace a newer token. The marker check still permits an explicit fresh login; ordinary refresh cannot become an implicit account switch.

Native `navigator.locks` serializes the cookie-mutating login/register/refresh/logout/logoutAll request-and-response sections. This prevents an already-dispatched old logout/refresh response from overwriting the fresh login's HttpOnly cookie. Identity and auth revision are rechecked inside the lock, not only when the UI clicked logout. A failed operation releases the lock, allowing a queued fresh login to proceed. No JWT, refresh token, password or cookie value enters the lock name or storage messages.

Logout navigation is owned by AuthContext's epoch-guarded completion. UserMenu/ProfilePage no longer unconditionally navigate after a late API response, so an old operation cannot redirect a newer account.

No backend, cookie policy, existing SignalR payload, UI design, localization or browser UA header is changed. Tests use real browser storage propagation, native Web Locks and shared HttpOnly cookies, with mocked HTTP/SignalR only. Publication update (November 30, 2026): the user authorized committing and pushing only these ten task-related files to `fix/cross-tab-session-logout`. Production API/proxy access, dev merge and deployment remain unauthorized. The index-empty note below records implementation-phase verification.

## Changed Files

- `src/shared/auth/tokenStorage.ts`: tab-local manual state, bounded non-credential logout schema/session pointer, stale identity guard and native cookie-operation lock.
- `src/shared/auth/AuthContext.tsx`: storage subscription, scoped local logout propagation and epoch-guarded navigation.
- `src/shared/api/httpClient.ts`: serialized refresh, owner/session binding and rejection of logout-invalidated responses.
- `src/shared/api/ecafeApi.ts`: serialized auth cookie operations, current-identity/revision checks at dispatch and pointer publication before releasing the login lock.
- `src/shared/layout/UserMenu.tsx`, `src/pages/customer/ProfilePage.tsx`: remove late unconditional logout navigation; existing AuthContext completion owns it.
- `scripts/cross-tab-logout-smoke.mjs`: 46 native two-page cases with distinct HttpOnly refresh-cookie values and token/session IDs.
- `scripts/auth-refresh-race-smoke.mjs`: one additional legacy-claim shared-cookie account-isolation assertion (37 total).
- `scripts/tenant-access-boundaries-smoke.mjs`: fixture timing only. Mutation-denial cases now arm the denial at the POST rather than letting an unrelated background list denial remove/disable the button before the click. All existing ACL assertions remain.
- This report.

## Final Verification

November 30, 2026 (Asia/Baku): 303 distinct scenarios passed; repeat runs are not added to this count.

- 46 new cross-tab cases: two actual pages in one BrowserContext; shared HttpOnly cookie; native trusted storage events; logout/logoutAll; normal close, no socket and offline; same/different-user fresh login; delayed native storage callback; delayed profile/refresh/bootstrap/logout responses; stale-A/fresh-B server-request and reload guards; malformed, superseded and legacy signals; 401/403/503/network logout failure; independent device preservation; actual API-helper/Web Locks sequencing including real Set-Cookie processing and failure unlock.
- 27 existing realtime session-revocation cases.
- 46 existing staff/profile deactivation cases.
- 51 existing customer account-deletion cases.
- 33 existing tenant-boundary cases.
- 37 deterministic auth/refresh-revision cases.
- 20 access-profile rules.
- 19 notification pagination API-helper cases.
- 24 notification pagination browser cases.

TypeScript, Vite production build, 2,484 matching AZ/EN/RU keys and `git diff --check` passed. Existing SignalR PURE-annotation/large-bundle warnings remain. The tenant fixture initially hit two timing failures (a correctly disabled/detached notification button after background denial); only the fixture timing was corrected, and its 33 cases then passed. Notification production code was not changed.

No `.env.local` exists in this worktree. Browser requests are restricted to the mocked `https://ecafe.test` origin; no production account, proxy or live mutation was used. The Git index remains empty.

## Limits and Rollout

- This storage signal is local user intent, not server authorization or proof that another device was revoked. A failed request or stale-tab API skip must not be presented as confirmed global logout. A successful logoutAll still relies on backend authority for independent devices.
- Complete current user/session/version claims allow immediate local matching. Incomplete legacy claims trigger authoritative validation instead; an actual outage can delay that fallback.
- Native Web Locks requires browser support and a secure context. Unsupported contexts retain identity/epoch/storage guards and existing functionality, but strict cross-tab Set-Cookie request serialization is unavailable there. The native lock path was exercised in the tested HTTPS Chrome context.
- Already-running old JavaScript cannot acquire new listeners/locks retroactively. Both tabs must load the updated frontend bundle once; this change does not force an automatic page reload.
- Coordination here covers login/register/refresh/logout/logoutAll only. It does not expand account-deletion/email-change cookie policies or promise serialization with old clients, direct HTTP callers, mobile clients or other origins.
