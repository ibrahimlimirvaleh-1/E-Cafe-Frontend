# Restaurant review likes for signed-in roles

## Scope

- Frontend branch: `feat/review-likes-all-roles`, based on `f306397` (the merged profile manager actions). The previous feature checkout was left clean and unchanged.
- Guests see the public like count, with no interactive heart and no reaction metadata request. The existing sign-in entry for writing reviews remains separate.
- Signed-in, verified profiles load bounded reaction metadata with the public review feed. Only an explicit server `canLike` (never an own review) enables the heart. Missing capability on an older backend remains count-only. An authorized manager on their own profile still gets the existing reply/report controls, but no likes.
- A missing reaction row in a successful authenticated batch is not shown as a currently visible review, matching existing hidden-review protection. A failed reaction read leaves the public feed/count available without actions.

## Contract and recovery

The existing PUT, numeric IDs, idempotency UUID, desired liked state and expected version are unchanged. Likes recover through the reaction-only operation lookup for all roles, including older customer intents. Customer create/edit/delete and manager reply/report retain their existing operation routes and authorization.

Reaction data is bound to the active scoped session and exact public page. Superseded reads are canceled/ignored, and failed or pending refreshes do not enable stale controls. An explicit retry following a missing receipt reads the target capability before sending the exact same UUID/body. A missing or revoked permission never causes a retry write.

## Denied-like recovery follow-up

A stale positive capability followed by an affiliation denial previously left the customer's shared operation locked, preventing an otherwise eligible review. A denied like now remains pending and checkable, rather than becoming permanently blocked. Denial alone never discards it.

Only an explicit lookup returning `404 ReviewRequestNotFound`, a fresh target reaction with a known negative capability, and a successful scoped data refresh can release that exact pending like. The active scope, in-memory intent and complete canonical storage intent must still match after each asynchronous step. This does not acknowledge success, send a write or generate a replacement UUID. The previous denial message is cleared so it does not appear in a newly permitted review form.

A receipt that exists follows normal recovery. A missing capability on an older server is not an authoritative denial. Failed lookup/capability/refresh reads, including 401/403 and transport uncertainty, retain the original UUID/body. Late responses cannot clear a replacement intent or a remounted restaurant/account/profile scope. Review creation, manager actions and moderation authorization are unchanged.

Backend test results were provided by the Backend chat separately. Its authorization covers all six existing signed-in roles, own author, active affiliation independent of the selected profile, hidden targets, stale revisions and scoped receipts. This change does not modify V5 rating forms, review scores, moderation, restaurant management, or translations.

## Verification and release

- TypeScript and Vite production build passed. Existing SignalR PURE annotation and bundle-size warnings remain.
- The final-source built-app browser suite passed 594 checks with 82 screenshots using mock HTTP. It retains the previous 520-check suite and covers immediate affiliation denial, explicit missing-receipt recovery, reload, missing capability, failed lookup/capability/refresh, applied-but-unconfirmed outcomes, replacement storage intents and restaurant/account/profile ABA. The customer explicitly saves a 4.2 review after rejected-like recovery; no extra like PUT is made. Existing six-role, V5, manager and moderation cases remain covered.
- 444 API/parser/receipt contracts, 37 auth race tests, 19 mapper checks, 165 V5 component checks with 18 screenshots, and 3455-key AZ/EN/RU i18n verification passed. The final build includes clearing the resolved denial message; its browser assertions verify that the warning is absent in the newly opened review dialog.
- Test completion waits for durable intent reconciliation, not the check button becoming hidden at the start of a request. Failed private reads are asserted to leave no enabled composer; ABA fixtures contain an actual target row and wait for authenticated controls, not transient count placeholders. The previous edited-reply selector correction is preserved.
- Actual loopback preview rendered guest/customer/own-manager views with the appropriate count or action. Preview uses synthetic data only and does not proxy production.
- Backend focused HTTP/PostgreSQL/authorization/route suite: 157 passed, zero failed/skipped (backend owner evidence). No combined real backend-browser E2E.

Mock preview: `http://127.0.0.1:5303/__preview/customer` (also `/guest` and `/manager` under `/__preview`). Logs, screenshots, preview probe and SHA256 manifest are in `Documents/Codex/2026-07-20/dem/work/review-likes-all-roles/`.

Deploy the supporting backend contract before enabling the corresponding frontend. The old backend omits `canLike`; the frontend fails closed in that case. No files were staged and no commit, push, merge or deploy was performed for this task.
