# Optional walk-in acknowledgment and item cancellation reason

## Scope and base

Tasks #157 and #159 are isolated on `fix/walkin-item-cancel-optional`, based on
dev `6c7940847a459ce7ccee641b470761bdda98c57b`. This base already includes the
separate #147 refresh fix. Other worktrees and the Axin branding commit are not
modified by this package. No Trello, backend, schema or live data changes.

## #157

The walk-in checkbox remains visible and initially unchecked, with an optional
caption. A valid selected table and guest count can be submitted without checking
it. The request carries its actual boolean, including `false`; there is no fake
acknowledgment. Stored new false and legacy true intents retain their original
UUID, deadline, guest count and flag across explicit retry/reload.

The existing endpoint and fields are unchanged. Backend accepts omitted or false
`customerConsent`; the frontend always sends an explicit boolean. A saved intent
with a missing/nonboolean flag is not treated as a valid locally-created intent.
Available-table selection, timezone/deadline, terms-change rejection, occupancy,
staff restaurant scope and guest-count validation remain. Other reservation/table
change consent flows and service closure/payment checks are unchanged.

## #159

Only the shared customer/waiter selected-product quantity cancellation form makes
the reason optional. Blank and whitespace input are canonically sent as `""`.
If a reason is supplied, its existing trimmed 3-500 character validation remains.
There is no new message/price/quantity limit or invented reason. Existing nonblank
pending intents and replay bodies retain their prior behavior; blank pending
intents now round-trip through the same storage and UUID/retry path.

The same selected-items endpoint applies when all remaining quantities are chosen.
Preparing orders still require the existing waiter/kitchen approval path: neither
stock nor billing is changed until the server confirms the applicable operation.
Read summaries omit an empty requester-reason row instead of displaying a bare
label. Full-order cancel/request reasons and kitchen approval/rejection reasons
remain mandatory, as do refund/moderation/departure rules. Permissions, stages,
currency/amount calculations and stock-return controls are unchanged.

## Copy and deployment boundary

`optional-walkin-item-cancel-ui-messages.json` contains the exact AZ/EN/RU handoff:
one new item-reason label and five updated values. Existing full walk-in and item
cancellation message fixtures are kept in sync; unrelated copy is untouched.

The two application layers must be rolled out together. An old backend may still
reject `false` or a blank reason; the client must show that real rejection, not
force a true acknowledgment, insert a reason, or claim a successful write. No
deployment, migration or production action is performed here.

## Evidence

Focused contracts verify true/false storage and payloads, deadline/scope guards,
blank and nonblank reasons, response mapping and exact selection/UUID recovery.
Built-app Chrome fixtures cover customer/waiter direct and preparing paths,
all-remaining quantities, optional captions, short invalid reasons, unknown result
replay, unchanged kitchen decision requirements, full cancellation rules and
320/390/desktop AZ/EN/RU light/dark layouts. Existing auth/profile ABA races are
retained. These are synthetic local HTTP/auth fixtures, not a live backend/DB or
combined business E2E test, and bank simulation is not real payment proof.

Final test counts, screenshots and file SHA256 manifest are kept outside Git in
`Documents/Codex/2026-07-20/dem/work/optional-walkin-item-cancel`. No stage, commit,
push, merge, deploy or independent Code Review has been requested for this package.
