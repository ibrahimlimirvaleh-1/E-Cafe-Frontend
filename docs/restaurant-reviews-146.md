# Restaurant Reviews #146: Frontend

## Scope And Status

Implemented in `feat/restaurant-reviews-146-ui` at
`C:/Users/mirvaleh.ibrahimli/.codex/worktrees/restaurant-reviews-146/E-Cafe-Frontend`.
Base/HEAD: `f6ec76f4da151fad87be271bfbbcfe8a0d3c6eaf`.
The direct UX/UI human implementation approval is message
`01a2841f-5427-78a2-85d8-e64b9d043a5b`; earlier discussion-only restrictions
are superseded for this scope.

68 task files, including one adjusted existing profile regression fixture.
Index is empty. No commit, push, merge, deployment, live API mutation or DB change.
Earlier holiday/error/header work and other checkouts are preserved.

## Product Integration

- Profile has a lazy-loaded Reviews panel and review deep link. Existing table,
  menu, campaign, photo, booking date and contract behavior remains.
- Profile/catalog rating uses server ratingAverage/ratingCount, never the visible
  review page or fallback 4.8. Missing/empty ratings are not zero-star ratings.
  Catalog uses existing list metadata without per-card review requests.
- Public review projection is reconstructed from safe fields only: first name,
  stars, plain text, date/edit marker, count and restaurant response.
- Actual customer5 reads own visit eligibility and visit version from the server;
  UI does not derive entitlement from reservation/order/payment status.
  Optional comment has server-provided technical maxCommentLength.
- Create/edit/delete retain a UUID and exact normalized body before sending.
  Unknown/reload exposes lookup; lookup404 permits explicit same-intent retry,
  not a new POST/UUID. Historical receipt is followed by current state reads.
- Likes send desired state plus the viewer's reaction version; no staff reaction
  grant or author-name-based ownership inference. Double click is locked.
- Manager route is actual selected3 + matching restaurant + EditRestaurantInfo.
  Reply uses replyVersion/canReply, including another manager's protected reply.
  Report requires reason and does not automatically hide content.
- Platform moderation requires actual global/selected1 AND explicit permission33,
  not AdminRoleIds or the generic admin permission shortcut. Reasons, reports and
  audit remain private. Restriction is visit-level; author deletion/recreation
  does not publish a restricted visit. Restore does not resurrect a deleted review.
- Audit Int64 IDs/cursors remain exact decimal strings, including values above
  JavaScript's safe integer range.
- Conflict retains the draft and its original version; explicit current-state
  comparison is required before continuing. A review that disappeared during a
  manager conflict is removed from the current view with an acknowledgement path.
- Reads abort on owner/component lifetime changes. Restaurant/locale/auth-scoped
  remounts prevent late data from another tenant/profile being applied. Existing
  auth/refresh logic is untouched; review transport does not auto-refresh/replay.
- Local cross-tab hints and visible focus refresh re-read current review data.
  No real-time global moderation delivery/SLA is claimed.

## Contract

Uses backend V1 in `Desktop/E-Cafe-Backend/docs/restaurant-reviews-146.md`:
public list/global summary; customer own visits/reactions/writes/receipt lookup;
manager list/reply/report/receipt lookup; separate platform list/reports/history/
restriction/receipt lookup. Prefix `/api/v1`, no-store reads, stable operation
kinds, separate visit/reaction/reply versions. Current authorization is always
enforced by the server. No #144/#145, claims/OTP, refund, stock or payment policy
was added.

`docs/restaurant-reviews-ui-messages.json`: final 103 keys/language, 309 exact
AZ/EN/RU values. Backend owner confirmed exact central-catalog synchronization.
No further copy changes are pending.

## Verification

- TypeScript and Vite build PASS. Existing SignalR annotation and large-main-chunk
  build warnings remain; no unrelated bundling refactor was attempted.
- 3,281 contract/auth regression assertions PASS across reviews, catalog,
  deadlines, preselection A/B/C/D, stock, refund, campaigns, holiday, auth races
  and access-profile rules. Of these, 19 mapper + 111 review API/receipt/privacy/
  storage/permission/Int64 assertions are #146-specific.
- 190 built-app browser checks PASS with local mock HTTP, 51 successful screenshots:
  public/private separation, global count vs page, star-only reviews, escaped text,
  create/edit/delete, eligibility, double click, desired reactions, same-UUID
  unknown/reload/retry, conflict draft, no401 replay, restricted recreation,
  manager foreign reply/report, platform permission/restriction/history, exact
  Int64 paging, restaurant ABA/late response, three languages and light/dark.
- 81 isolated controlled-component browser checks PASS, 18 screenshots: native
  radio keyboard/focus, optional text, validation before submit, busy state,
  plain text, reaction rendering and read states.
- Existing profile regression PASS: AZ/EN/RU, guest/customer/manager, six
  viewports, working hours, menu, photo dialog/focus, dark mode, booking URL and
  contract. Its menu selector now targets the second tab explicitly; the fixture
  supplies authoritative ratingCount for its nonempty rating.
- 3,435 i18n keys/placeholders and feature handoff parity PASS; diff check PASS.
- CSS zoom200 and 320/390/1440 layouts tested. No native screen-reader or physical
  device test. Synthetic UI checks do not prove DB authorization/concurrency or
  real service eligibility.
- Earlier QA failures exposed the missing reload recovery message and missing
  acknowledgement for a disappeared manager review; both are covered in final
  tests. One inactive-staff fixture was corrected rather than changing auth;
  the final effect-driven unlock assertion waits for the actual DOM update.

## Preview And Artifacts

Only synthetic local data, no upstream proxy:
`http://127.0.0.1:5296/__preview/customer`
(and `/__preview/guest`, `/__preview/manager`, `/__preview/admin`).
Actual HTTP200 and built-app Chrome render verified for customer/manager/admin.
The preview is explicitly `--mock`; its role/session fixture is never imported
by application code.

Artifacts:
`C:/Users/mirvaleh.ibrahimli/Documents/Codex/2026-07-20/dem/work/restaurant-reviews-146/`.
Final build/contracts/browser/components/profile logs, browser-final screenshots,
preview renders and `frontend-manifest.json` with exact task paths/SHA256.

Backend owner separately reported real PostgreSQL/MVC tests and full backend
regression; those are not frontend-run evidence. Combined real browser + backend
+ real DB E2E was NOT performed. No production/provider mutation or bank
certification is claimed. Source is frozen for review, not committed/pushed.
