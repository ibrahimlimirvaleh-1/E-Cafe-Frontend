# Payments / Reports V2: Implemented Scope

Branch: `feat/payments-reports-v2-ui`. Base: `0122e8347c7e044334505d43ebdeebee13a1c5ee`.
The approved business and V2 design are referenced from the existing UX artifacts; those artifacts and older worktrees were not edited.

## Available In This Package

- The existing waiter session bill and manager reservation/close-review bill now compose a cash / physical POS / split record form. The existing order, kitchen, arrival, deposit, preselection, cancellation and explicit table-close flows remain in place.
- Exact minor-unit input and formatting use BigInt. The cash portion and tendered notes are distinct; only explicitly confirmed components are submitted. Cash 30 confirmed / POS 70 not confirmed records 30, not 100. Tender 50 produces change 20, not an additional receipt.
- Native payment-method radios, tender shortcuts, confirmation checkboxes, current balance, actual payment history and received/change receipt information are localized in AZ/EN/RU. No bank details or card inputs exist.
- The existing authorized owner/platform report endpoints support the server's new `sales`, `purchases`, `production` and `product-sales` kinds. Managers retain their existing operational reports, not these financial kinds.
- Sales waiter, original payment recorder and payment method are separate server filters. The same qualifying-receipt semantics are supplied by the server; the browser does not allocate an order's sales proportionally to cash/card or calculate totals from a page.
- Historical cost gaps remain null/incomplete. Aggregate profit or margin absent from the server is not reconstructed. Ready production, preparing orders and waste are distinct server projections.
- Product top/least lists preserve the server's positive-quantity ordering. Never-sold products are separate, explicitly all-history; reporting-period inputs and period context are hidden for that view. Year reports render all 12 server month buckets, including zero/incomplete buckets without inventing missing values.
- Quarter/year are limited to the new server report kinds. Existing report periods, custom-range rules, timezone/report-day and export behavior are retained. Platform financial kinds require explicit restaurant selection from the existing authorized overview metadata; no staff-management endpoint or new grant is used.

## Core Contract And Safety

`GET/POST /api/v1/table-sessions/{id}/bill/manual-payments` and `GET .../requests/{requestId}` use the actual backend V1 DTOs. The write has exactly eight required fields: requestId, billFingerprint, expectedRemainingAmount, cashAmount, cardAmount, cashReceivedAmount, cashConfirmed and cardConfirmed. Money is a canonical two-decimal string. The existing numeric(10,2) / bill-total maximum is preserved; extra precision, exponents and invalid amounts are rejected, never rounded/clamped.

Actual manager/assigned-waiter profile scope plus `ManagePayments` gates requests, and server `canRecord` remains authoritative. Owner/admin/customer/kitchen do not gain manual writes. The existing simulated Online path is separate. Backend capability guards prevent mixing simulated/test funds with physical records; this UI does not bypass them.

The shared cross-tab slot stores only UUID/fingerprint. The exact request body stays in the originating login-session's sessionStorage. Storage ownership and native Web Locks are checked before sending. Unsupported locking with a trusted empty slot disables only the new form, not an unrelated legacy workflow. Unreadable or pending intent remains blocked.

An acknowledged historical receipt is reconciled with fresh manual context AND the existing current bill before success/intent clearing. Lost responses, 401/403, transport failures, parse failures and refresh failures retain the original UUID/body. Exact request-not-found allows an explicit same-intent retry only where the original body is available. Another tab can check the UUID but cannot reconstruct a write. A private orphan after another tab clears the shared slot remains checkable. Late responses cannot clear a newer intent or cross an account/profile/session generation. No automatic new UUID/retry or table close is introduced.

Known changed-bill rejection preserves the draft and requires explicit review of the current bill; physical confirmation flags reset. A paid bill does not imply that service ended. Existing explicit close guards still apply.

New report responses are checked for valid options, finite data, exact year-month cardinality and positive top/least quantities. Report failure/scope change hides old financial history. Metadata denial also blocks the report until an explicit refresh succeeds.

## Not Completed / Business Decisions Pending

This is NOT completion of the full six-task package. No guessed correction/refund or waiter-fee adapter is exposed. The backend owner obtained explicit human direction to settle these in Business chat:

1. Allocation when a proportional refund does not divide into whole minor units.
2. Refund allocation across existing online/deposit/manual sources.
3. Payment-method correction after refund processing starts.
4. The precise event at which a new historical waiter-fee snapshot is fixed.

The historical fee ledger is absent, so current employee/restaurant fee settings are not retroactively applied. Existing Online/order-refund behavior is preserved, not claimed to be the new physical POS refund. Production history with missing original Ready quantity/cost is explicitly incomplete. The waiter monitor reuses its existing server session/order data; it does not manufacture per-table debt filters/counts from the currently loaded page or add N+1 financial reads to all cards.

## Verification

- TypeScript project build and production Vite build passed. Existing SignalR PURE-annotation warnings remain dependency output, not source errors.
- 103 exact money, strict API/report parsing, storage ownership and request-body checks passed.
- 120 built-app manual-payment browser checks / 18 screenshots passed: confirmed partials, exact change, duplicate click, reload, before/after dropped response, native two-tab orphan recovery, newer intent, logout-late-response, 403 retention, receipt-then-refresh denial, draft conflict, unsupported locking, manager and three-language desktop/390/320 themes.
- 94 built-app report checks / 18 screenshots passed: owner/platform versus manager DOM/request boundaries, explicit platform restaurant, separate AND filters, page 2, 12 months, export, incomplete cost, top/least/never-sold, report/metadata denial cleanup, explicit recovery after access is restored and 44px mobile controls.
- Existing dashboard report, waiter workspace and 380 walk-in browser assertions passed. Auth race suite: 37 passed. I18n: 3801 matching nonempty keys / three languages; 99 new handoff keys / 297 values.
- Combined isolated bridge run `d83582c5cb8d423bb0ed257e6a2ac862`: 15 checks passed using the actual compiled form, MVC, billing/manual services, EF and a disposable GUID PostgreSQL database. Cash 30 / tender 50 gave remaining 70 / change 20; POS 70 response was intentionally lost, then reload + same-UUID lookup returned the result with exactly TWO payment POSTs and TWO saved rows. Shell/login identity is synthetic, not production JWT/MFA proof. The backend owner verified host exit, owned database disposal and PostgreSQL stop. Raw wire proof is outside Git under `dem/tmp/payments-reports-bridge/combined-01/`.

The combined bridge build preceded report-only metadata-denial and mobile-control cleanup; manual-payment sources were unchanged. The final report build has the separate 94-check proof above. A browser attempt started while Rollup was replacing assets failed at initial setup and is excluded; the completed artifact was rerun successfully. Mock-browser aggregates/authorization are not backend SQL/security proof; backend PG/HTTP suites are separately owned and reported. No real bank/POS/provider, physical phone, live DB or production mutation was tested. No full-repository or formal independent Code Review claim is made.

## Preview And Publication

`node scripts/payments-reports-preview.mjs --mock` serves only built assets and isolated in-memory fixtures on loopback port 5319. Entry paths: `/__preview/waiter`, `/__preview/manager`, `/__preview/owner`, `/__preview/platform`. It never forwards to any backend/provider. Chrome verified keyboard selection, no horizontal overflow, actual logo assets and no page errors over real local HTTP.

Source index stays empty. No stage, commit, push, merge, deploy, live migration or Trello change is authorized/performed. This implementation requires the paired backend feature; a mock preview is not a deployment.

## P2 physical confirmation follow-up

Successful authoritative context reads invalidate both editable cash/POS confirmations if the bill fingerprint, currency, total, deposit credit, paid amount or remaining amount changes. This applies to ordinary manual refresh, Check result after a definite conflict, explicit Accept latest and receipt reconciliation. Method, cash portion and tender text remain drafts; identical financial context does not discard a valid confirmation.

The immutable pending body/UUID, storage ownership, same-body retry, unknown/403 lock and actor/session/scope/abort guards remain in the existing operation hook unchanged. No refresh sends a payment POST. A different confirmed amount needs a new explicit physical confirmation and explicit submit; an outstanding unknown request keeps its original body and UUID.

The added cash/card/split matrix covers Check result, Accept latest and ordinary refresh, including paid-only remaining-balance changes with an unchanged bill fingerprint, deposit-only changes, fingerprint-only changes and an identical-context control. It also verifies preserved draft values, no auto-write/new UUID, and the exact new body only after reconfirmation. Before the runtime fix the cash/Check result case failed with the previous checkbox still checked; red evidence is retained outside Git. Final test counts and source hashes are recorded in the separate Code Review follow-up report.