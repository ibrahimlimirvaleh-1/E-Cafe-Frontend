# Table Panoramas

## Scope

Implemented from the approved `ecafe-table-360-v1` UX handoff and final two-group controls. Isolated branch `feat/table-panorama-ui`, base `fb24408610792b9111a87e27c0c542e9c6cb8901`. Existing profile/navigation/heart worktrees are not modified.

- Public restaurant tables and reservation table cards have separate view/select controls, never nested buttons. Panorama reads do not gate reservation availability, deposit, cutoff, consent or preselection.
- Ordinary table photos remain independent. No panorama, disabled feature or failed optional metadata means no panorama CTA, not a booking failure.
- `/admin/tables` includes a separate restaurant/table panorama band. Platform administrator role 1 plus `ManageTablePanoramas` (36), a verified live session/profile and server `canManage` are required for writes. Active own manager role 3 gets read-only metadata and stored previews, including while disabled. Owner and generic admin-role arrays do not grant this feature.
- Server context, not restaurant/table fallback rows, supplies the actual name, IDs, versions and media for mutations and confirmations. Enabling an empty restaurant is allowed. Disable and per-table delete are different confirmations.

## API

Dedicated API contracts live in `src/features/tablePanorama`. All reads/writes use no-store, caller cancellation, existing finite transport deadlines, no 401 auto replay and no side-effect logout on this optional feature.

| Audience | Context |
| --- | --- |
| Public | `GET /api/v1/restaurants/{rid}/table-panoramas` |
| Platform admin | `GET /api/v1/admin/restaurants/{rid}/table-panoramas` |
| Own manager | `GET /api/v1/manager/restaurants/{rid}/table-panoramas` |

Admin setting PUT uses `/setting`; table PUT/DELETE uses `/{tableId}`; receipt lookup uses `/operations/{requestId}`. Save body uses an acknowledged `imageFileId`. Each mutation has immutable `requestId` and `expectedVersion`. No-op receipts may retain the existing version, including version 0 for deleting an already-empty table. Receipt is historical; success also requires rereading current context.

Public media path is `/api/v1/restaurants/{rid}/tables/{tid}/panorama/{version}`. Admin/manager paths are checked against their exact scoped contract. Arbitrary URLs, mismatched IDs/versions, unsupported policy and malformed geometry fail closed. Media is fetched as an authenticated Blob, never a raw JWT-bearing URL. Public anonymous access still works under the backend catalog policy.

Upload reuses singular `/api/v1/file/upload` with multipart `File` and `FileTypeId` from server policy (9). Only confirmed positive file ID can start the UUID-protected table save. Upload has no UUID: unknown upload is an uncertain temporary artifact, not a changed table. No automatic reupload, new save intent or compensation delete. A manual repeat upload can leave an additional temporary artifact for existing orphan cleanup. Selected local file is retained on upload failure.

Policy comes from the server: prepared single-frame 2:1 JPEG/PNG/WebP, maximum bytes/dimension/pixels. UI and local selection validation display/use those limits; the backend remains authoritative. No stitching, generation, video, camera, payment or demo asset is offered.

## Recovery And Isolation

Before mutation, the canonical operation is stored in actor/session/restaurant-scoped sessionStorage and verified. Storage failure blocks transport. Unknown results survive component close/reload; only explicit receipt check or same-intent retry is offered. An exact `TablePanoramaRequestNotFound` 404 plus successful current context permits explicit draft review/release; transport/auth/lookup errors do not discard it. Conflicts preserve the draft and require explicit review, never silent version overwrite.

Receipt success followed by failed context refresh remains recoverable. Request completion must still own the exact stored UUID/body and active scope. Newer stored intent, session/profile/restaurant/language generation changes and unmount cannot be cleared or updated by late results. 401/403 hides private context while preserving recovery identity.

Public metadata refreshes only on the current table surface: initial read, visible focus/visibility and 60-second visible checks; hidden work is aborted. This is not an instant global invalidation promise. Backend checks effective flag/version on every media read; previously downloaded bytes cannot be remotely recalled. Metadata failure removes the optional CTA without blocking booking.

## Viewer

Pinned, self-hosted Pannellum 2.5.7 is used as the panorama engine. Unmodified vendor JS/CSS and MIT `COPYING` are retained under `public/vendor/pannellum/2.5.7`. Their bytes were compared with the official pinned CDN. Raw JS is 56,407 bytes, CSS 9,677 bytes. No npm dependency or lockfile change.

The renderer component, vendor JS/CSS and panorama are requested only after explicit view/preview. No hover/viewport prefetch, hidden mount or autorotation. Normal browser cache after prior explicit use is allowed. Native dialog supplies inert background, keyboard focus containment, Escape, focus return, loading/error/retry/fallback. Renderer `destroy()` releases its WebGL context; close/context change aborts reads and revokes Blob URLs. ResizeObserver is cleaned up. Direction/zoom/reset support reduced motion and preserve browser Ctrl/Meta zoom.

Final controls are four directions in one capsule and minus/plus in the second. Mobile controls are 44px, groups 203px/100px; 390px side-by-side and 320px whole-group wrap. Desktop controls are 36px. Reservation selection remains a separate 44px button with visible keyboard focus.

## Localization And Test Boundaries

`table-panorama-ui-messages.json` has 77 new keys per AZ/EN/RU, 231 values, with matching placeholders. Existing catalog values/format are preserved. Backend owns the exact central resource synchronization and six API error translations.

The explicitly mocked preview and browser fixture never proxy production. CC0 Poly Haven test panorama exists only under `scripts/fixtures/table-panorama`, is not shipped to `public`, imported by product code or seeded. Fixtures use synthetic accounts/restaurants/tables and mock authorization/storage; browser evidence is not server authorization proof.

Browser tests use actual Chrome and Pannellum WebGL: pixel variation/movement, click-only loading, touch emulation, keyboard/focus, 320/390/desktop/light/dark/languages, CRUD, flag preservation, optional-file failure, UUID/lookup/conflict/storage and late scope. Physical phone, real cloud object storage, production panoramas/performance, live bucket ACL and combined real-browser/backend E2E are not claimed. Backend owner separately verifies real PostgreSQL/HTTP/native decoding.

## Local Use

Build with the existing TypeScript/Vite workflow. `node scripts/table-panorama-preview.mjs --mock` serves loopback port 5316 by default. `/__preview/customer`, `/__preview/guest`, `/__preview/admin` and `/__preview/manager` are test-server-only bootstraps, not production role selectors. This server is intentionally synthetic and never forwards API traffic.

No commit, push, merge, deployment, production activation, upload or database mutation is performed by this implementation task. Paired backend rollout and migration are prerequisites for actual feature data; missing backend remains fail-soft for reservations.

## Final Verification

The final unchanged production build passed TypeScript and Vite. Existing SignalR PURE-annotation and large-chunk warnings remain; no zero-warning claim. Final browser runs started only after build completion; no concurrent rebuild was counted as test evidence.

| Check | Result |
| --- | --- |
| Panorama built-app browser | 138 checks, 7 screenshots, PASS |
| Panorama strict contract/no-op/parser | 45 checks, PASS |
| Existing preselection browser | 283 checks, 66 screenshots, PASS |
| Existing menu/preselection visibility | 112 checks, 30 screenshots, PASS |
| Existing reservation creation/recovery | 204 checks, 21 screenshots, PASS |
| Existing arrival cutoff browser | PASS |
| Existing deterministic auth races | 37 checks, PASS |
| Existing customer preselection contracts | 282 checks, PASS |
| AZ/EN/RU catalog parity | 3697 keys/language, matching placeholders, PASS |
| Actual loopback mock preview | HTTP 200, real Chrome canvas=1, no page errors |

Only the old reservation tests' click locator moved from the former whole-card button to the separate selection button. Their existing business assertions remain. Tests include native modal focus, mouse drag and CDP touch emulation, not a physical-device claim. Local mock preview is `http://127.0.0.1:5316/__preview/customer` (also `/__preview/admin`, `/__preview/manager`, `/__preview/guest`). Final logs, screenshots and SHA manifest are outside Git under the owner's `dem/tmp/table-panorama-view` and `dem/work/table-panorama-view` folders. The implementation evidence above predates the independent review; follow-up results are recorded below.

## Post-review P2 fixes

Ordinary same-session access-token refresh used to invalidate the non-reactive credential revision captured by the
panorama hook. The hook now uses a pure stable session identity: actual user/global role, session ID/version,
permissions and restaurant assignments. Credential ID/expiry changes preserve that identity; changes to access claims,
logout, selected profile/restaurant generation and late-response guards still invalidate the old scope. The shared
auth client and usePanoramaOperation UUID/storage ownership, receipt lookup and retry logic are unchanged.

Six new built-app regressions cover idle public viewing/admin mutation, held image/initial context/save and unknown
receipt recovery across a real auth-client refresh with a changed synthetic credential. The first regression failed on
the original build. On the fixed source, all 167 panorama mock-browser assertions/7 screenshots passed, as did 55
parser/session contracts, 112 menu/preselection visibility checks/30 screenshots, 204 creation checks/21 screenshots,
37 deterministic auth cases and 3697-key AZ/EN/RU parity. The stable-identity contracts explicitly reject different
user, role, session, session-version, permission and assignment identities. TypeScript/Vite passed with the existing
SignalR annotation and chunk-size warnings.

The independent original reproduction now shows a working canvas after refresh, one successful admin write, and normal
focus metadata refresh. A held-write logout probe retains the original UUID/body and removes private context without
resending or accepting a late receipt. Backend counterpart: panorama-only generic downloads recheck current file usage
and live admin access after storage; its eight new real-PG cases are recorded in the backend report.

Builds/tests ran in isolated reviewer scratch copies without .env files, preserving the existing owner preview. All
browser business APIs/auth/storage are synthetic; this is not combined live-backend E2E, physical-device or real-cloud
verification. No commit, push, merge, deployment or live mutation was performed.
