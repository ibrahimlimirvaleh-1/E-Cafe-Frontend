# Admin MFA integration

Worktree: `frontend-admin-mfa`. Branch: `security/admin-mfa-ui`.
Base: `origin/dev` at `7658ebd` (includes the realtime token renewal fix).
Commit and push of this isolated MFA work were authorized separately. Merge,
deployment, APK and live account mutations remain outside that authorization.

## Completed

- [x] Preserve all previous work in separate worktrees.
- [x] Login accepts either tokens or an MFA challenge. A challenge does not create
  a new user, record a browser session, issue tokens or start a new SignalR session.
  Existing healthy sessions are not expired by an invalid MFA code.
- [x] Authenticator and 32-hex single-use recovery modes for login. Refreshing,
  cancelling or leaving the login screen clears the challenge. Expiry is visible.
- [x] Admin-only profile security status, password-confirmed enrollment, local QR
  plus manual Base32 key, TOTP activation and recovery-code replacement. Replacement
  accepts only a new six-digit TOTP, not a recovery code. No disable endpoint.
- [x] Sensitive payloads stay in memory. No storage, query string, console or
  telemetry output. Dialog close/navigation aborts requests and removes secrets.
  QR uses pinned MIT `qrcode-generator` 2.0.4 locally, with no external QR service.
- [x] Cookie-sensitive verification/activation/replacement uses the existing
  browser auth-cookie lock. Queued stale work and foreign-cookie owners fail closed.
- [x] Duplicate submissions blocked; requests time out after 20 seconds without
  automatic mutation retries or treating a network failure as successful auth.
- [x] Successful activation/replacement ends the old local auth and realtime
  session without another server logout request. One-time codes remain in a
  dedicated in-memory save dialog across the automatic login redirect.
- [x] An explicit owner lease permits only an in-flight MFA response after an
  early server revocation. New login/logout or profile change invalidates it.
  A fresh login clears an already-visible recovery screen as well.
- [x] A real second tab's native storage logout/revalidation cannot erase the
  initiating tab's successful recovery response. Manual navigation clears secrets.
- [x] Explicit code download and saved acknowledgement. Closing discards the
  memory-only display. No later recovery-code read endpoint is assumed.
- [x] AZ/EN/RU text and 320/390/1440 light/dark checks. QR pixels and brand assets
  are checked; horizontal page/dialog overflow is rejected by the browser suite.

## API and Rollout

The six `/user/mfa/*` routes are centralized in `endpoints.ts`; `mfaApi.ts` validates
all output schemas. Invalid/mixed rollout responses fail closed, including status
404 (no setup action until status can be verified). Named error codes are used,
never translated text. Authentication remains server-authoritative.

`Authentication:Mfa:RequireForSuperAdmins` is a backend-only rollout switch. With
it false, an unenrolled admin can sign in and enroll. Enrolled admins always need
MFA, regardless of this flag. With enforcement enabled, an unenrolled login is
blocked with `MfaEnrollmentRequired`; the UI does not create an enrollment bypass.

TOTP steps are single-use on the backend. A code just used for sign-in must not
be reused for replacement; wait for a new authenticator code. All session/device
revocation decisions and code consumption remain backend responsibilities.

If a mutation commits but its response is lost, the UI cannot recover one-time
codes from storage. Sign in with the authenticator and generate a new set using
a new TOTP. No unverified result is presented as a successful operation.

## Verification

All browser HTTP/WS traffic uses local fake credentials and intercepted routes.
No production request, secret, enrollment, login or refresh is used.

- `admin-mfa-contract-smoke.mjs`: 38 API/schema/isolation/localization contracts,
  including auth-cookie lock serialization and foreign-cookie rejection. In CI.
- `admin-mfa-browser-smoke.mjs`: 45 scenarios, real AuthProvider and SignalR SDK,
  StrictMode, roles 1-6, errors/expiry/timeout, duplicate submit, recovery download,
  early revocation, stale/new login, native two-page storage propagation and layout.
- Existing regressions: auth refresh 37, realtime token 18, real-SDK token 12,
  realtime revocation 27, cross-tab logout 46, account deletion 51, access profile
  20, notification action races 6. Total with MFA: 300 numbered cases.
- TypeScript/lint (`tsc -b`), Vite build and i18n verification (2527 matching keys).
  Existing dependency PURE annotations and large-chunk warnings remain.

The browser suite writes 54 screenshots under `dist/admin-mfa-smoke/` (ignored),
including `login-en-1440-light.png`, `enroll-az-390-light.png` and
`recovery-ru-320-dark.png`. Screenshots contain only synthetic fixture data.
Run builds before this suite because Vite cleans `dist` during build.

Local UI preview: `http://127.0.0.1:5244/` (root and entry module HTTP 200 checked).
No production proxy config was copied. The normal app expects a local backend on
8080 for interactive account use; MFA screens were exercised with mocks, not live
accounts. Native mobile integration and live admin enrollment are outside scope.

## Handoff

`docs/admin-mfa-ui-messages.json` contains 43 keys for each language. Backend should
resynchronize the final `ui.mfa.regenerateDescription` values: they now explicitly
require a new authenticator code and prohibit reusing the sign-in code. No other
new key was added after the original 43-key handoff.

Production changes are limited to AuthPage, the profile section, the small MFA API
module/central routes and narrowly scoped AuthContext completion ownership. Other
tenant, refresh, cross-tab logout, token and account deletion guards remain intact.
