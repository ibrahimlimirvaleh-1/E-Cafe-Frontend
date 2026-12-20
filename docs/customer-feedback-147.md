# Customer Feedback #147

## Scope

Implements the approved v3 help center, not public restaurant reviews or campaigns.
The customer launcher is bottom-right, not a new header control or customer tab.
Its two choices are ECafe support and a restaurant. The profile menu and chooser
link to `/requests`; restaurant context comes from the actual loaded profile.
No synthetic content, role picker, fake save or timers are in production components.

Customer drafts remain in page memory only. Refresh recovery is reserved for an
already submitted canonical operation, not a server draft/autosave feature.

## Access And Routes

- Customer: actual Customer 5, verified session, `/requests`.
- Manager: selected Manager 3, active own assignment, permission 34
  (`ManageCustomerFeedback`), `/admin/customer-requests?restaurantId=...`.
  A real owner account with an actual manager profile is supported; an Owner
  profile does not receive access. Global PlatformAdmin is not a substitute.
- Support: actual PlatformAdmin 1, permission 35 (`ManagePlatformFeedback`),
  `/admin/support-requests`.
- Restaurant oversight: same platform guard, `/admin/restaurant-requests`,
  optionally filtered by a positive restaurantId. Read-only: no message,
  resolution, operation lookup or read-ack is emitted by that view.

The current session/profile verification and the backend remain authoritative.
New guards do not reuse the broad AdminRoleIds or grant existing owners new rights.
The dedicated API capabilities and per-thread flags must be present and valid;
missing, failed or revoked capability reads do not become an empty successful feed.

## API Integration

The existing `/api/v1` prefix is retained. Roots: `/feedback`,
`/restaurants/{id}/feedback`, `/admin/feedback/support`,
`/admin/feedback/oversight`. Typed response parsers select known fields, validate
scope, versions, sequences, opaque cursors and media paths. All requests are
no-store, caller-cancellable, use existing finite deadlines, and suppress automatic
401 write replay/session side effects.

The server provides the 16KiB text-write transport bound, page size and optional
image policy. There is no new client character/business limit. Before a write,
the UTF-8 size of the serialized canonical JSON body is compared to that metadata.
Images use the existing central singular `/file/upload`, only confirmed upload
IDs, the actual permitted types/size, then object-authorized entry blob reads.
Private API image paths never become plain img sources, public file URLs or
catalog/gallery data. Blob URLs are revoked on replacement/unmount; the local
file preview is likewise ephemeral. No compensating file delete is sent after an
uncertain operation that might already have attached the file.

Only the customer's own record metadata is fetched, lazily when expanded, and
scoped to the chosen restaurant where applicable. Linking never mutates an order,
reservation or financial record. Restaurant/search/record/list/page transitions
abort superseded transport work and preserve explicitly selected context safely.

## Writes And Recovery

Create, message, resolve and reopen have a generated UUID and immutable canonical
payload. A sessionStorage intent is keyed by user, server session, audience and
restaurant before the business write. It is removed only by its exact owner after
a matching receipt and a successful current-thread read. Receipts are historical
applied proof, not assumed current capabilities or current thread state.

Unknown transport/auth/read-refresh results keep that same UUID/body. Close/reopen
and reload offer receipt lookup, not a new create. Only the exact server
FeedbackRequestNotFound allows an explicit same-request retry. Different saved
intent, account/profile ABA or storage failure cannot be cleared by an old result.
Known FeedbackInvalid 400/413 and version/lifecycle conflicts do not discard the
unsent draft. Conflicts require an explicit current-state review before a new
operation; there is no silent version overwrite.

Conversation text is rendered as plain text, and operator presentation is role-only.
Messages are immutable: no edit/delete UI. First staff reply activates the thread;
resolution needs an explanation; the customer must provide a reason to reopen.
A normal message cannot silently reopen a resolved thread.

Read markers are a separate explicit action, up to the last loaded entry only.
Notification read is not conversation read, and oversight does not acknowledge for
managers. The existing in-app notification refresh hint is reused only while the
inbox is mounted; refresh/focus work is coalesced and no new polling/SSE transport
is added. Type40 FeedbackThread targets validate IDs and route to the proper
customer/manager/support view. Existing order/review/campaign routes remain intact.
This feature adds no email, native push or SMS sending.

## UI Verification And Boundaries

The focused scripts are `feedback-contract-smoke.mjs` and
`feedback-browser-smoke.mjs`; the latter serves the actual production build in
Chrome with isolated synthetic HTTP/WebSocket fixtures. It covers supported and
unsupported roles, native dialog focus/Escape/return, send/reply/resolve/reopen,
unknown and reload recovery, storage ownership, conflict draft retention, private
images/upload failure, paging, search cancellation and profile ABA. Layout cases
include 320/390/1440, AZ/EN/RU, light/dark, reduced motion, a short viewport and
200% CSS zoom. These are not physical mobile keyboard or screen-reader tests.

Final command results and source SHA256 values are recorded outside Git in the
task's frontend manifest/report. Existing auth races and announcement editor
contract regressions are run separately. Backend real PostgreSQL/HTTP tests are
owned separately; this frontend mock browser run is not combined real
browser/backend/object-storage/realtime E2E proof.

`feedback-preview.mjs --mock` serves only loopback and never proxies API requests.
Its `/__preview/customer`, `/__preview/manager`, `/__preview/support` and
`/__preview/oversight` entries use disposable synthetic sessions/data. They are
test tooling, not production roles or an authentication bypass in the app.
Existing Google font requests may occur in the app shell; preview verification
blocks external assets and confirms zero external API traffic.

No commit, staging, push, merge, deployment, Trello change or live mutation is
part of this implementation. All previous worktrees and unrelated source are
preserved. The linked customer record APIs and new permission/migration rollout
must be deployed with the backend package before the feature works against a
real server; a stale backend is not presented as a successful empty inbox.

## Review follow-up: historical restaurant names

The server's historical thread contract allows a positive restaurant ID with a
null restaurant name after soft deletion. The parser accepts this exact nullable
name while retaining destination, ID, actor/scope and malformed-response checks.
Inbox and conversation share the same destination-aware title: a missing name
uses the existing localized restaurant label plus its retained ID. It never
becomes a support label. No new translation, API, permission or write rule is
introduced. Mixed support/restaurant, reload and zero-POST scenarios cover all
three languages on mobile and desktop; backend uses a real isolated PG history
test. Combined real browser/backend E2E remains untested.

## Audience strategy refactor

The immutable audience strategy table centralizes the existing frontend access
decision and route selection. useFeedbackScope still verifies the actual session,
profile, user and epoch and keeps the same storage key and ABA current() guard.
Unknown or inherited object keys cannot select a strategy. Permission/profile
helpers remain authoritative for UI eligibility; backend access remains decisive.
No operation state, UUID recovery, endpoint or write behavior changes.
