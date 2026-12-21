# Restaurant discovery and support notification integration

Frontend base: dev `d43b5656d42020c2345a9c0e1575ca4f9715978b`, isolated on
`feat/restaurant-launch-support-notifications-ui`. Earlier feedback, optional
walk-in/cancellation and Axin changes are retained in that base or preserved in
their separate worktrees. No live deployment or provider call belongs to this task.

## Contract

Restaurant discovery uses the existing notification response and endpoints:
type 41 / `RestaurantDiscovered`, related entity `RestaurantDiscovery`, related
ID equal to restaurant ID, JSON payload `{ restaurantId: positiveInt32 }`.
The frontend constructs only `/restaurants/{id}`. Wrong/missing/mismatched IDs,
malformed payloads and wrong entity kinds do not receive a destination. Extra
URL or targetPath fields never control navigation. A global row may omit its
restaurantId; if present it must match. This is an existing public route, not a
new permission or automatic staff-profile selection. Notification recipient
authorization and the once-only publication policy remain server responsibilities.

The approved backend audience is all active registered Customers when the
restaurant first becomes active and public-contract eligible, with a durable
once-only marker, no reactivation resend and no retrospective baseline blast.
There is no public eligibility endpoint/body change for the frontend.

New support-creation email/mobile channels retain the existing in-app type 40 /
`FeedbackUpdated`, `FeedbackThread`, `{ feedbackTarget: 'support', threadId,
restaurantId: null }`, linked to `/admin/support-requests?threadId=...` only for
the existing platform-admin/ManagePlatformFeedback-35 capability. Other feedback
targets, reply/reopen/resolve channels and oversight rights are not broadened.
Only generic notification copy belongs in delivery; private message/image content
must not be supplied by the server notification projection or payload.

## Existing surfaces

The bell and notifications page already display escaped server-localized title
and message, acknowledge through the existing API, and use scoped/stale-action
guards. Those request and role/session behaviors remain unchanged. The current
web code has mobile-download/module settings but no native token registration,
Expo SDK, React Native bridge or browser-push permission flow to extend. Native
push relies on the backend's existing authenticated inbox refresh path. No mobile
repository, permission prompt, new route or arbitrary deep URL is introduced.

No new frontend copy key is required for this routing change. Real delivery
success, configured providers, device tokens and OS permissions are not inferred
from frontend rendering. These must be verified independently by the backend
owner with isolated provider mocks, not live messages to customers or admins.

`restaurant-discovery-notification-copy.json` is a test/documentation snapshot of
the two backend resource keys (six exact AZ/EN/RU values), not a production
frontend catalog or fallback notification. Browser fixtures substitute the
synthetic restaurant name into that snapshot. Support notification text in the
browser suite is deliberately generic QA text, not real customer content.

## Verification

The new target contract covers valid positive Int32 boundaries, malformed IDs,
entity/restaurant mismatches, malicious extra URL fields, all received-role
public links, support permission boundaries, and existing campaign/customer/
manager destinations. The built-app Chrome fixture covers 320/390/1440 viewports,
AZ/EN/RU, light/dark, bell/list navigation, single acknowledgment under double
click, denied acknowledgment, and unauthorized support access. It mocks all API,
WebSocket and font stylesheet traffic; it never sends a live notification or
provider request. Existing notification-action race tests cover account/profile
ABA and stale acknowledgment behavior without changing that hook.

Actual native app source is not present in this frontend repository. Backend
installation support for authorized support administrators is not evidence of
an installed shell, configured provider, valid token, OS permission or successful
email/push delivery. No combined real browser/backend/provider E2E is claimed.

Final owner checks: TypeScript and Vite builds passed; 60 new target contracts,
165 existing campaign contracts, 116 feedback contracts, six notification-action
race scenarios, 37 auth cases and 3620 locale keys passed. The final built-app
browser suite passed 201 checks with 24 screenshots. Its first fixture attempt
blocked Google Fonts as unexpected and lacked the empty public-table response;
both fixture gaps were corrected without changing application behavior. One
existing race-script launch initially lacked the configured Chrome path; rerun
with the installed Chrome passed. Vite retains existing SignalR annotation
warnings. These are owner implementation checks, not an independent Code Review.

Local preview: `http://127.0.0.1:5314/__preview/discovery` and
`http://127.0.0.1:5314/__preview/support`. The workspace-only preview helper serves
this build and synthetic, in-memory feedback/notification fixtures. It has no API
proxy or provider forwarding. Both entries returned HTTP 200 and were checked
with actual Chrome navigation; these are mock accounts, not real sessions or
customer records. The real backend/provider integration remains separate.

Final tests and file hashes are recorded outside Git under
`Documents/Codex/2026-07-20/dem/work/restaurant-launch-support-notifications`.
No commit, push, merge, deployment, Trello, live fanout or DB mutation is authorized.
