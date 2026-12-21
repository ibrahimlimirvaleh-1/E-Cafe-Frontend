# Feedback inbox refresh and restaurant selection

## Scope

Based on dev `2181209031b5be6be1b8206e7a55f4bd902a212f`, isolated in
`fix/feedback-inbox-refresh`. Other worktrees, including the separately committed
Axin v9 brand change, are not part of this package. No backend, API, permission,
schema, localization, notification delivery or write/recovery contract changes.

## Read behavior

- Keep the current list and conversation DOM during a same-scope background
  refresh. A screen-reader loading status and `aria-busy` remain; stale thread
  data is read-only. Composer, mark-read and history paging wait for fresh reads.
- Thread metadata and first-page entries start together. Neither response alone
  enables writes or supplies a successful refresh. Conflict review uses the same
  parallel all-success read, preserving the draft and operation protections.
- Failed reads discard the affected stored projection. A list authorization or
  not-found failure also blocks the conversation until a new list read succeeds.
  Scope, account/profile generation, thread, filter and language identity remain
  isolated; aborted or superseded responses cannot restore old content.
- Coalesce visible-page notification/focus/visibility hints for 150ms. If reads
  are in flight, finish that batch and queue one subsequent refresh, rather than
  repeatedly aborting it. Explicit post-write/conflict reads are not dropped.
- Preserve the existing capabilities gate on initial access and explicit runtime
  revalidation. This is not a promise to remove all initial loading or server and
  network latency. Successful refresh still replaces pages using server cursors.

The request graph changes from `capabilities -> thread -> entries` to
`capabilities -> (thread + entries)`; list loading still follows capabilities.
Ordinary conversation refresh changes from `thread -> entries` to simultaneous
reads. These are request-dependency observations, not production timing results.
The number of endpoints per normal read is unchanged. The browser regression
holds both handlers independently to prove neither depends on the other's reply.

## Restaurant picker

One labeled native select replaces the separate search field/button plus select.
The existing paged endpoint is called with an empty search. "More" passes each
server cursor through, appends unique options and preserves the selected ID.
No automatic first restaurant, forced selection, all-at-once catalog download or
hardcoded restaurant is introduced. Contextual prefill and optional own-record
association retain their existing behavior. No new translation keys are needed.

## Verification boundaries

The built-app Chrome suite covers parallel handlers, pending-refresh DOM and draft
preservation, disabled writes, notification burst/queued refresh, image reuse,
401/403/404/500 read failures, successful sibling after failure, list denial,
filter/language changes and the existing profile ABA/UUID/recovery regressions.
It also covers 45 paged restaurant options and 320/390/1440 light/dark AZ/EN/RU.
API fixtures and authentication are synthetic. No combined real browser/backend
E2E, production HAR, native-device performance or full repository suite is claimed.
The local preview explicitly uses `feedback-preview.mjs --mock`, never proxies to
production and is independent of older preview processes.

Final counts, source hashes, screenshots and preview URL are recorded outside Git
under `Documents/Codex/2026-07-20/dem/work/feedback-inbox-refresh`. There is no
commit, push, merge or deployment authorization for this package.

## Review P2 correction: denied refresh recovery

List and thread busy flags now describe a read that can actually start. A gated
return with missing capabilities, runtime loading or denied access releases the
local network-busy flag. The existing capabilities/runtime.error/accessLost
guards remain unchanged: no private DOM or writes become available on that
release. Visible refresh hints can request a fresh list after a list denial;
only an authorized list followed by both successful thread responses restores
the conversation. Customer and manager regressions retain the draft, exercise
repeated denial, hold each response separately and verify zero POST/read-ack.
The existing in-flight burst coalescing and UUID/recovery tests remain in scope.
Thread refresh and conflict-review actions retain explicit capability/access
guards while the local network is idle. Fresh automatic reads do not silently
accept a version conflict; explicit conflict review is still required.
