# Platform announcement audience and internal links

## Checkout and Scope

Frontend branch `feat/announcement-audience-links-ui`, based on updated `origin/dev` at `4cccdb4771d655bac04c28f6a64424e507553b5d`. The base includes the previously pushed review-like changes. Desktop holiday and other feature worktrees were not edited.

This extends platform ProductAnnouncements, not restaurant campaigns. Management remains behind the existing verified PlatformAdmin route. The server retains actual administrator, live permission, session and MFA authorization. The frontend does not introduce a role grant, external destination, notification broadcast or automatic publication.

## Contract and Presentation

Existing announcement create/update/publish/unpublish/list/acknowledgement routes remain. New announcements use `destination: InternalLink`, independent role IDs, nullable restaurant context and a safe `targetPath`. Server metadata supplies the role choices and technical bounds: title 120, body 600 and path 2048 characters. Incomplete translated drafts remain saveable; publication still requires all three texts and explicit confirmation.

Restaurant options come only from the dedicated authenticated announcement endpoint. Search is explicit, pages contain at most 30 ascending IDs, and more results use the returned cursor. An existing selected ID is resolved through its detail endpoint, including when outside the current page. A missing/inaccessible selection is preserved and blocks edits/new publication; it never silently becomes global. Query, selection and account changes abort or ignore superseded requests. Changing selection invalidates its prior validation immediately. Unpublishing an existing record does not acquire a new dependency on restaurant-option availability.

Customer role 5 means all eligible signed-in customer profiles without a reservation, visit or restaurant-association condition. Staff roles are scoped by server-verified active assignments at the selected restaurant. A null restaurant remains site-wide; platform administration remains global. The pending batch's restaurant identifies the acting profile, not the announcement target. Public panel role/session/locale ownership, acknowledgement version, quiet failures and sensitive-route/form deferral are retained.

Internal paths must begin with one slash and pass raw/decoded whitespace, control, backslash, network-path, malformed/nested encoding, dot-segment, nested query/fragment scheme and fixed-origin checks. Validation decodes once but navigation uses the original string. Normal query/hash links and UTF-8 escapes work. Opening a link still passes through the destination route's normal authorization. Legacy enum destinations with null new fields keep their original role-specific mapping; editing their text alone does not migrate them. Changing their link/audience/context explicitly uses InternalLink.

## Unknown Results and Concurrency

The server's existing create contract has no idempotency UUID or receipt lookup. No such guarantee is invented. Before a write, its draft, original target/version and a client-only ownership nonce are retained in session storage scoped to the administrator and JWT session. This nonce is never sent to the API. Unavailable storage prevents sending the write.

A valid acknowledged response is required before success. Definite validation/version rejections preserve the editable draft; conflicts require an explicit latest-version choice. Auth, transport, malformed response or other uncertain outcomes retain the original draft and prevent blind creation/replay, including after reload. Checking saved announcements performs reads only. An administrator can explicitly choose a server record and confirm opening that record; the dialog states that this is not proof of the original operation's outcome. No content-equality heuristic, automatic retry or synthetic success is used. Independent creates in another client are not claimed to be idempotent.

Successful or failed late writes cannot clear another stored intention or apply to a different authenticated scope. The existing HTTP adapter retains no-store, caller cancellation and disabled automatic auth replay/session effects. No global auth or permission policy was modified.

## Verification

- Final TypeScript and Vite build passed. Existing SignalR PURE annotation and large-bundle warnings remain.
- Final built-app mocked HTTP suite after review fixes: **95 scenarios**, retaining the preceding 92 scenarios and adding three same-restaurant conflict cases. There are 36 AZ/EN/RU desktop/390/320 light/dark screenshots. This covers customer-wide visibility, all staff scopes, global null context, route non-permission, unsafe paths, selected restaurant outside a page, missing selection, search/cursor retention, late reads, unknown pre/post-save outcomes, reload, explicit reconciliation, storage failure, account changes and existing receipts/conflicts/publication behavior. Failed metadata is not shown as an authoritative empty list.
- **92** pure and mocked-adapter contracts passed, including raw/encoded U+FEFF rejection and valid UTF-8 query/hash paths; **6** development StrictMode scenarios passed, and **37** auth races passed.
- **3473** matching nonempty AZ/EN/RU keys and placeholder parity passed. The handoff adds exactly 18 keys per language; pre-existing values and catalog formatting are preserved.
- Separate Backend owner evidence: **141** HTTP/PostgreSQL/localization cases passed with no skips; Release build had zero warnings/errors. These are not combined browser/backend/database E2E results.
- Actual loopback preview rendered six role choices, the selected restaurant detail and internal path at 1440 light and 320 dark, with no writes or uncaught browser errors. Screenshots disable transient CSS animations when capturing theme changes.

The original browser fixture hostname was not a secure context for `crypto.randomUUID`; the runner now uses loopback, without weakening runtime recovery. Native select option tests wait for attachment and the fresh response rather than expecting closed native options to be visibly painted. Title selectors are explicitly scoped so the added restaurant search field cannot collide with them.

## Review Follow-Up

The reviewer confirmed a same-restaurant 409 recovery lock: opening the latest record reset validity while the mounted selector did not revalidate its unchanged ID. Every explicit editor opening now advances a client-only editor revision and remounts the scoped restaurant selector. Its prior requests are aborted; fresh selection validation is required even when the ID or server version is unchanged. Validation is not forced true. New browser cases cover named and numeric conflicts, preservation of the stale draft until explicit latest-version selection, disabled Save during a held lookup, successful second PUT with the new version, and unavailable-then-restored selection without changing the ID.

U+FEFF was already rejected by JavaScript whitespace rules but was accepted by the server policy. The frontend now states that exclusion explicitly in both raw and once-decoded checks. Paired contract cases reject raw and encoded BOM in direct validation, admin parsing, pending parsing and navigation, while valid UTF-8 remains allowed. The backend owner applies the corresponding decisive server policy fix and HTTP/PostgreSQL tests; its follow-up report records that evidence separately.

All ten named types in the touched announcement feature now have individual matching files under `src/features/announcements/types/`, including the three new contracts and the existing API/owner types. Imports are type-only where appropriate; no JSON fields, request bodies or destination constants changed. No unrelated feature types were moved. The original fifteen-file hash snapshot is preserved before the new twenty-five-file freeze.

## Evidence and Preview

Mock-only preview: `http://127.0.0.1:5304/__preview/admin`, owned PID 27020. It serves the actual production build with synthetic in-memory data and no outbound business API, database or provider access. No demo content was added to production source. Other preview processes were left untouched.

Artifacts are under `Documents/Codex/2026-07-20/dem/work/`: `announcement-audience-verified-browser/`, its log, `announcement-audience-final-build.log`, the contract/StrictMode/auth/i18n logs, and `announcement-audience-preview-*.png`. The final file manifest is `announcement-audience-links/frontend-manifest.json` in that workspace.

Deploy the supporting backend before the new frontend. Missing/invalid capabilities fail closed; older clients may quietly ignore unsupported InternalLink cards until refreshed. Legacy rows, receipts and history are preserved by the backend's additive change. Published translation overrides remain subject to the existing translation publication policy.

No stage, commit, push, merge, deployment, live mutation, external mail or provider call was performed. This follow-up is prepared for resubmission to the existing Code Review chat; independent finding closure is not claimed by the implementation owner.
