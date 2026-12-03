# Authenticator recovery UI

Branch: `security/mfa-authenticator-recovery-ui`.
Worktree: `frontend-mfa-authenticator-recovery`.
Base: `origin/dev` at `7525798` (includes the original admin MFA feature).
Commit and push of this isolated change were authorized separately. Merge,
deployment, APK and live account changes remain outside that authorization.

## Flow

After successful admin recovery-code verification, navigation opens
`/account#mfa-security`. This is only a navigation intent, never authorization.
Ordinary and TOTP sign-ins retain their existing home destination.

The status endpoint supplies `canReplaceAuthenticator` and
`recoveryAuthorizationExpiresAt`. The replacement action is visible only for an
enabled admin with a usable server grant. TOTP/old sessions and JWT claims cannot
enable it. Legacy status responses default to no grant; malformed partial new
responses fail closed. Without a grant the section explains recovery-code sign-in.

The user confirms their current password via `POST /user/mfa/replacement`.
The pending secret is rendered as a local QR and manual key using the existing
encoder. Passwords are cleared on submission. Closing, changing account/profile,
or navigating away removes the secret and aborts outstanding work.

The dialog shows the earlier of the original authorization deadline and the
pending secret's expiry. Neither a refresh nor an explicit resume extends it.
Expiry clears the QR, key and inputs. Reopening requires the password again;
the server returns the existing pending secret/expiry for this same session.
Another device's pending state is never replaced by the UI.

`POST /user/mfa/replacement/confirm` sends only the new phone's six-digit TOTP.
The old authenticator remains valid until server confirmation. On success the
existing MFA owner lease, auth-cookie lock and local-session termination run,
then the ten new recovery codes are displayed once with explicit download.
Early terminal events and another real tab's logout/revalidation cannot erase
that initiating response. A fresh login, including the same user with a new
session/epoch, invalidates old work and cannot be logged out by a stale response.

If a confirmation is already in flight at the time boundary, the server's
transaction result remains authoritative. The countdown is not used to discard a
successful response that the server authorized before its deadline.

## Boundaries

- Grant/session/version validation and the five-minute window are server-owned.
- Request bodies contain only `{currentPassword}` or `{code}`. No client grant,
  user ID, role, session ID, permission deadline or JWT claim is accepted as proof.
- `MfaRecoveryAuthorizationInvalid` and code `1148` map by code, including HTTP
  409 business errors, without expiring a healthy auth session.
- Existing password, wrong-TOTP, session, lockout and rate errors remain intact.
- No automatic mutation retries, new persistent state or external QR service.
- Pending/current secrets and codes never enter storage, request URLs or console.
- Closing a dialog does not promise server-side cancellation of pending setup.
- A lost success response cannot recover one-time codes; sign in with the new
  authenticator and replace the recovery-code book using a new TOTP if needed.
- `AuthContext`, token storage and HTTP refresh/revocation policies are unchanged.

Only the replacement modal adds a separate fixed action area below its scrolling
form body, keeping mobile commands visible without covering inputs. The manual
setup key is expandable. Existing enrollment and code-book dialogs retain their
styling. Navigation to the MFA anchor accounts for headers.

## Verification

All browser HTTP/WS traffic is mocked with synthetic credentials. No production
API, account, authenticator, email, login or refresh was used.

- 58 MFA API/schema/isolation/localization contracts (38 original + 20 recovery).
- 64 real AuthProvider/SDK browser scenarios (45 original + 19 recovery).
- Coverage includes legacy/malformed status, TOTP versus recovery sign-in,
  spoofed claims, explicit same-QR resume, unchanged expiry after refresh,
  incorrect password/TOTP, old-key retention before commit, authorization expiry
  before/during requests, 409/numeric1148, no automatic retries, another device's
  pending setup, same/different-user stale login, native two-page logout events,
  successful ten-code receipt and mobile action visibility.
- Existing auth-refresh 37, realtime-token 18, access-profile 20,
  account-deletion 51, realtime-revocation 27, cross-tab logout 46,
  notification-action 6 and real-SDK token 12 cases are included in regression.
  Total: 339 numbered checks.
- TypeScript/lint (`tsc -b`), Vite build, i18n verification (2537 matching keys).
  Existing dependency PURE annotations and bundle-size warnings remain.

One pre-existing cross-tab smoke assertion could read the old React render just
after an API cookie-lock promise resolved. Its `active()` helper now waits for the
expected user render before the unchanged token, cookie and no-reload assertions.
The isolated 46-case rerun also passed before that timing stabilization.

The browser suite writes 108 screenshots to ignored `dist/admin-mfa-smoke/`.
New views include `replacement-settings-az-390-light.png`,
`replacement-az-390-light.png`, `replacement-ru-320-dark.png`, and
`replacement-recovery-en-1440-dark.png`. It checks horizontal overflow, visible
replacement actions, actual brand assets and QR pixels across AZ/EN/RU at
320/390/1440 widths in light/dark themes. Build before running this suite because
Vite cleans `dist`. No screenshots or generated build files belong in a commit.

Local preview: `http://127.0.0.1:5245/` (root and entry-module HTTP 200 checked).
Its proxy is explicitly local `127.0.0.1:8080`; no production `.env.local` was
copied. Interactive live-account testing and native/mobile app changes are not
part of this frontend task. Previous work remains in its original worktrees.

## Localization Handoff

`docs/mfa-authenticator-recovery-ui-messages.json` contains exactly 10 new
`ui.mfaReplacement.*` keys in AZ/EN/RU with a shared `{{time}}` placeholder.
The original 43 MFA keys are unchanged. Backend can import this JSON as its
server UI catalog. The new business error is mapped locally by name and `1148`.
