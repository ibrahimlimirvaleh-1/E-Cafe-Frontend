# Profile Menu, Navigation And Review Hearts

Implementation branch: `fix/profile-menu-navigation-review-heart`, from fresh dev
`b6e44a4` (including the previously pushed restaurant-discovery integration).
The approved UX reference is `ecafe-profile-menu-polish-v1`; its complete handoff
and implementation request were read. Earlier worktrees and logo assets are not
modified. No backend, endpoint, permission, translation-key or dependency change.

## Changes And Diagnosis

The existing body portal remains. Customer links now use 252px desktop / 242px
mobile panels, a nine-pixel trigger gap, minimum 48px rows, 18px Lucide icons,
left-aligned 12px/500 labels, a 13px panel radius and a restrained shadow. Resize,
scroll, viewport bounds, real avatar/name/role, logout and multi-profile switching
remain. Native links are not ARIA menuitems. Arrow keys, Home/End, Escape with
trigger focus, outside pointer and focus exit close/navigation are supported.
Modified clicks retain browser new-tab behavior. No demo user data is in source.

The audited navigation already used React Router links. A baseline Chrome fixture
reproduced the perceived heart refresh with only **one document request**: the
public feed was cleared and reloaded, disconnecting the original heart DOM node.
This is evidence of surface replacement, not proof of a site-wide document
reload. Other deliberate document navigations, including external payment
handoffs and explicit chunk-error Reload, were not altered.

The old lazy-route wrapper also allocated a new React.lazy object each mount,
causing a loading fallback even when revisiting an already loaded page. Its lazy
object now survives ordinary remounts; only explicit chunk retry creates a new
one. Previously eager auth/catalog/not-found pages now use the existing guarded
lazy-route mechanism too. React.lazy construction does not call the import
loader. There is no prefetch, hover fetch, speculative data fetch, hidden page
mount or service worker. Page-specific code/data starts on navigation; normal
cache and already visited module code are retained, not authenticated page state.
Existing auth/permission guards and chunk-only error/retry semantics remain.

After a confirmed like receipt, only the target reaction is read and merged into
the current same-page/scope reaction snapshot. It is not an optimistic success.
Unrelated review DOM, loaded pagination and customer visit/form state remain.
The target read is abortable and rejects stale page, restaurant, account and
session results. An unreadable target loses its old card; an explicit empty
current result falls back to full server list/summary/context revalidation rather
than inventing a rating/count. Other review writes still use their original full
refresh. The earlier 403 + exact missing receipt + explicit revoked capability
recovery still requires its full successful refresh before releasing the intent.
UUID/body identity, ownership, unknown-result lookup and no blind retry remain.

Only the selected SVG fill uses the red heart token. Stroke, count, outer border,
surface and focus styling remain neutral. The native button remains type=button;
aria-disabled plus an explicit click guard preserves focused-button identity
during a pending write without allowing duplicate mouse/touch/keyboard actions.

## Verification

Initial owner checks (counts are separate suites, not additive unique coverage):

- TypeScript build and Vite build passed; existing SignalR annotation warnings.
- New built-app Chrome suite: 374 checks, 24 screenshots. AZ/EN/RU, 320/390/1440,
  light/dark, long labels, native menu keyboard/focus, real multi-profile switch,
  stable document identity, zero speculative target requests before click/hover,
  back/forward, native Ctrl/middle-click new tabs, explicit deep-link reload.
- Heart coverage: touch, Space/unlike, visible keyboard focus, same DOM and screen
  position, neutral border/stroke/count, 40-row pagination retained, one write on
  rapid clicks, no form submit/URL/document change, known failure, unknown receipt
  recovery, hidden target/global summary, restaurant ABA and original UUID.
- Existing suites: 19 rating mapper, 444 API/storage/scope contracts, 165 review
  components, 594 built-app review checks (82 screenshots), 32 route/chunk/profile
  checks (four screenshots), 37 auth cases, six notification-action races,
  116 feedback contracts, 3620 matching locale keys.
- Baseline: 380px menu and disconnected heart during full feed refresh, one
  document request. Relevant baseline source blobs match the new branch base;
  the earlier worktree/build was read only.
- Running loopback preview returned HTTP 200. Actual Chrome confirmed touch
  like and profile/requests SPA links with unchanged document identity.

Early fixture attempts needed the actual multi-profile chooser and Reviews tab,
a real loopback static document for native popup navigation, and idempotent
menu opening after a modified click. The existing review ABA locator could match
20 old-route count spans before the next route committed; it now waits for the
specific foreign review. These are recorded test-harness fixes, not silently
counted as passing attempts. Initial target-read-empty handling in the new test
was corrected to respect a known receipt and explicit current visibility.

All business HTTP and realtime traffic used isolated fixtures. This is not real
backend/DB/live-user mutation, native-device/OS keyboard, screen-reader or full
production E2E evidence. Responsive/long-text checks are not a dedicated native
browser-zoom audit. No real review or heart was sent to production.

## P2 Recovery Follow-Up

The initial independent review found that a confirmed applied like could not
complete after reload when its target had been on the second loaded page.
`refreshOne` treated an absent local target/snapshot as a changed scope and threw
before either caller could select the full-refresh fallback. The original UUID
correctly remained pending, but its lock also disabled More, leaving no UI path
to load that target. The independent exact-base comparison reproduced the
regression; the historical review/report and original owner manifest are retained.

The approved narrow fix separates those conditions. An already aborted parent
signal, inactive hook or invalid scope still throws. A current scope without an
in-place snapshot or loaded target returns false, selecting the existing full
server feed/summary/customer-context refresh. Post-await controller, snapshot,
scope and stored-intent ownership guards are unchanged. There is no catch-all
AbortError fallback, receipt-only success, blind intent clearing or new write.

Three browser regressions now cover customer and foreign-restaurant staff
reaction scopes, plus a customer fallback denied with 403 before a later
successful recheck. Each loses the applied second-page write response, reloads
with only the first 20 rows, checks the original UUID, and verifies full reads,
unlocked pagination and the actual stored reaction after loading More. Failed
full refresh retains the exact intent and lock; successful recovery sends no
additional review POST/PUT. Existing normal in-place success, hidden target and scope
ABA cases remain in the same suite.

Before rebuilding, the new regression failed against the unchanged original
build (index SHA256 `c68a5221c64ec32d454c0e7e9d6f7f8ae45a48ce448eb70043eefcc4e92ad826`).
After the fix, TypeScript/Vite, 45 focused recovery assertions, the full updated
419-check browser suite (24 screenshots), 594 existing review browser checks,
32 route/chunk checks, 444 API contracts, 165 components, 19 mapper cases, 37 auth
cases, six notification races, 116 feedback contracts and 3620 locale keys passed.
Counts are not additive unique coverage. The verification results are under
`work/profile-menu-navigation-review-heart/p2-fix`; the red attempt is retained
separately and is not counted as a passing run. Only this document, the existing
acceptance script and `useReviewReactions.ts` change from the initial 13-file
review package. No other runtime file is altered by this follow-up.

## Preview And Freeze

`http://127.0.0.1:5315/__preview/customer` serves this build with synthetic,
in-memory customer review/feedback data. The workspace-only helper has no API
proxy, external provider forwarding or real login. It is not a live deployment.

Exact file hashes, test logs, baseline, screenshots and preview proof are outside
Git under `Documents/Codex/2026-07-20/dem/work/profile-menu-navigation-review-heart`.
The initial independent review's P2 is addressed by the owner follow-up above;
independent closure is pending a second review. This package is not staged,
committed, pushed, merged or deployed. Earlier task approvals do not authorize
those operations here.
