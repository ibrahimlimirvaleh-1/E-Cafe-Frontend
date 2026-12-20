# Platform Announcement Editor

## Scope And Base

Frontend branch `feat/platform-announcement-editor-ui` starts at
`b4b2a341d924c7288050fbdcda524d13ccb9dfab`. This includes PR 261 and the
previous editor-refresh package, including its corrected maximum-Int32 cursor
boundary. The old refresh worktree and Desktop checkout were not changed.

The approved editor is implemented in the real admin route, not a prototype:
Content, Audience, Publication; desktop live preview; a separate mobile preview
and final review; explicit server save followed by explicit publication. New
announcements cannot be published directly from the list without that review.
Published records remain read-only until unpublish. Unpublishing is not blocked
solely because the related restaurant has become unavailable.

## Preserved Contracts

- Title 120/body 600 and all three nonblank translations at publication remain.
  Incomplete translations may still be explicitly saved as a draft.
- Audience restaurant is one positive ID or null. Customers are global;
  staff eligibility follows the chosen restaurant/live profile; administrators
  retain the existing global guard. Summaries do not grant recipient permissions.
- A native-dialog searchable picker uses real list/detail/cursor responses.
  Names and IDs remain visible; absent/inactive selections are not reset to null.
- The link builder uses existing destinations and restaurant profile/reviews
  routes. Valid unrepresented legacy paths/query/fragments are read-only until
  explicit replacement. No arbitrary URL editor, implicit `/account` fallback,
  no-link policy, scheduler, delivery channels, or new permissions were added.
- Existing expiry input remains explicitly UTC. Editing unrelated fields keeps
  an unchanged server expiry's seconds rather than silently truncating them.

## Images And Button Labels

The agreed additive contract supports nullable `imageFileId` and per-language
`buttonLabel`. Omitted fields remain omitted in legacy pending bodies; explicit
null clears. A missing label uses the existing default Open in that language,
not another language's custom label. Limits/policy come from capabilities.

Uploads use central `endpoints.files.upload` (`/file/upload`, singular), multipart
File and policy FileTypeId, and require a confirmed positive response ID. No
announcement write occurs while uploading. Unsent upload failures do not lock
or publish the draft, and uncertain business writes do not delete uploaded files.

Attached media uses authenticated versioned announcement image reads; temporary
own-upload previews use the existing protected file view. The recipient never
receives an upload ID through the new card contract. The client uses blobs, not
raw private image URLs, with ownership/abort checks and object-URL cleanup.
No production default image, mock API fallback, or synthetic post was added.

## Draft And Exit Safety

Session-scoped UI cache and separate pending-write recovery remain. Unknown
create is not server-idempotent: it stays frozen for the existing manual record
reconciliation, without automatic repeat POST/new operation. Original body/nonce,
image/label presence, expected version, account/profile ownership and conflict
guards are preserved. A fresh list/capabilities read precedes editor restoration.

Explicit list exits and same-origin links offer stay/discard/save-and-leave;
hard unload uses the native warning. Successful save-and-leave waits for the
actual result. Ordinary history navigation uses the existing router and cached
draft recovery, not a global history monkey patch. Storage failure blocks writes.
Local cache is not server autosave and is not promised after a new login/tab close.

## Verification

- TypeScript and Vite production build PASS. Existing large-chunk/SignalR
  annotation warnings remain; no zero-warning frontend build claim.
- 157 contract checks PASS, including field presence, strict media URLs,
  upload policy, singular route, malformed acknowledgements and legacy recovery.
- 120 built-app Chrome mock-HTTP/WS scenarios PASS, 44 screenshots, zero page
  errors. Includes inherited roles/receipts/version/409/refresh/max-ID coverage,
  images, custom/default localized labels, separate save/publish, upload failures,
  unknown image/label write, explicit exits, picker keyboard and stale image actor.
- 6 development StrictMode cases, 37 auth races, 3523-key AZ/EN/RU parity PASS.
- Actual loopback preview verified HTTP 200, whole image/blob rendering, refresh,
  1440/390/320/720 widths, light/dark, native picker focus, zero business writes.
  Images there are synthetic demo content, not real platform publications.

Browser evidence is mocked, not combined real backend/object-storage E2E. The
backend's separate 317+126 HTTP/PostgreSQL checks are reported in its own chat.
Physical devices, native virtual keyboard and screen-reader certification were
not performed. The 720-width check is not claimed as real browser 200% zoom.

Evidence and local-only helpers are outside Git under
`Documents/Codex/2026-07-20/dem/work/platform-announcement-editor`.
Preview: `http://127.0.0.1:5307/__preview/admin` (in-memory mock, no outbound API).
No formal Code Review, stage, commit, push, merge, deployment or live mutation
was started for this new package.
