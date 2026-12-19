# Announcement Editor Refresh State

## Scope

The recorded refresh remains on `/admin/announcements` but closes the new-draft
form because its editing state only existed in React memory. The editor now
stores its open state, unsent fields, selected language, and expiry input in
tab-local session storage, scoped by actual administrator user and JWT session.
Explicitly returning to the list removes this UI snapshot.

This is not a server save, publication, idempotency key, or permission grant.
Incomplete paths and empty role selections are retained as input only. The
existing strict API parser and save validation still reject invalid writes.

## Safety

- Restore waits for successful current-session admin list and capabilities reads.
- An existing record is re-read through the existing descending-ID paginated
  endpoint before the editor opens. Its original version remains the write basis.
- A newer version, changed publication status, or missing record blocks writes;
  the local draft remains until the administrator explicitly accepts latest data.
- Restaurant selection is freshly validated, including selected-by-ID lookup.
- Pending-write recovery is separate and always takes precedence over editor
  state. Refresh does not clear it, generate another write, or imply success.
- Auth/session ownership, request cancellation, stale response, and conflict
  guards remain in place. Failed metadata reads do not erase the saved draft;
  the existing refresh action retries restoration.
- No backend, route contract, database, translation, or global navigation changes.

## Verification Boundary

The video was viewed at one-second intervals across its entire 8.37-second
duration. Local tests use the built application in Chrome with isolated mocked
HTTP/WebSocket responses, not the deployed API or real customer/admin data.
They cover blank and filled new-draft refresh, AZ/EN/RU and form language,
incomplete input, list reset, legacy edits, current versions, changed/deleted/
published records, metadata failure/retry, and existing uncertain-write recovery.

Initial pre-review results: TypeScript and Vite production build passed; 111 contract checks,
104 built-app Chrome scenarios (44 screenshots), 6 development StrictMode cases,
37 auth-race cases, and 3473-key AZ/EN/RU parity passed. The separate loopback
mock preview was verified HTTP 200, rendered on desktop/mobile, and preserved
unsent fields and restaurant selection through refresh with zero write requests.
Vite retains the pre-existing large-chunk and SignalR annotation warnings.

No commit, push, merge, deployment, or production mutation is part of this fix.

## Post-review P3 correction

The restore cursor now respects the existing API's Int32 query type. For a saved
record at the maximum Int32 ID, restoration requests the ordinary first page
instead of calculating an out-of-range exclusive beforeId cursor. If that ID
still exists, it must be on the first descending-ID page. If it was deleted,
the existing not-found/conflict behavior retains the local draft and blocks
writes. The named maximumAnnouncementCursor is a wire-type constant, not a new
business limit or configurable policy. Other IDs keep their existing bounded
lookup, and no API contract or backend change was introduced.

The mock API now enforces the same Int32 cursor upper bound. Two regressions
cover present and deleted maximum-ID records: refresh performs no write,
existing drafts can be explicitly saved using the original expectedVersion,
and deleted records are not recreated. Independent follow-up probes also verify
that original pending-write body/nonce retains priority over malformed UI-only
state and refresh sends no second POST.

Final verification after this correction: TypeScript/Vite build, 111 contracts,
106 built-app mock browser scenarios with 44 screenshots, 6 StrictMode cases,
37 auth races and 3473-key AZ/EN/RU verification PASS. Existing build warnings
remain. No combined real backend/database E2E, physical device or native screen
reader certification is claimed. No stage, commit, push, merge, deployment or
live API/database mutation was performed.