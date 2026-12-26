# Report #160 Completion

The deployed Payments/Reports V2 is the starting point, not an unimplemented mock. Its deployment and later manual/online separation are recorded in the existing Code Review deployment receipts. This follow-up does not rewrite payment, refund, reservation, CTA, kitchen or stock operations.

## Source Acceptance Map

| Requirement | Baseline | Follow-up |
| --- | --- | --- |
| Payment method / original recorder / sales waiter | Separate server AND filters and payment-row fields already exist | Retain and render real actor names consistently |
| Sales detail | Generic historical line projection, waiter ID only | Scoped account/order drill-down, server-authorized detail |
| Account / product gross profit | Historical cost/null propagation exists for sales lines | Separate canonical aggregate views, no page-only arithmetic |
| Top / least 10 | Existing server positive-quantity ranks | Preserve |
| Never sold | Separate all-history server view | Preserve, no period implication |
| Annual 12 months | Existing four new financial report kinds | Retain and extend only where actual server contract provides buckets |
| Daily / weekly / monthly / quarterly / yearly | Quarter/year limited to four new kinds | All report kinds, including payment reports, with server period support |
| Purchases | Purchase-only movements, actual units/costs | Preserve |
| Production | Ready projection, preparing/waste distinct, unknown historical values null | Preserve |
| Waiter sales | No aggregate/account read model | New read-only report from actual server contract |
| Restaurant reporting day | Request-local hour selector only | Persisted restaurant setting, actual permissions/capabilities; not a new blanket finance-write grant |

## Business Boundaries

The later confirmed waiter commission policy fixes the waiter and effective rate when a sale is served, then accrues only after the account is fully paid and closed. Each waiter earns commission only on their own served sales. Missing historical rates are not inferred from current settings, and commission is not a wage payout. The separate commission backend and its report contract are not part of this read-report follow-up; missing commission still displays as incomplete.

The later human decision in `ecafe-160-service-commission-confirmed.md` supersedes the earlier refund-driven negative-fee rule: partial or full refunds for real service do not reduce the service commission, in either the original or a later period. Only a correction of an erroneous or duplicate sale can adjust its corresponding commission base while preserving the original record and audit relationship; the correction-period presentation is still undecided. For example, an existing eligible fee of 5 on real service of 100 remains 5 after a refund of 20 or 100. This is a business boundary, not an executed new fee-ledger test. The current server's `feeAmount: null` continues to render incomplete; no runtime retrocalculation or financial history rewrite was introduced.

Cumulative minor-unit refund adjustment is now approved in Business chat; older documents describing that single issue as undecided are historical. Mixed online/deposit/manual refund allocation and method correction after refund begins remain separate decisions. This report task does not rewrite refunds.

The report-day editor's permission and mixed-restaurant semantics must follow the backend's confirmed contract and any concrete Business decision, not inferred ownership. No fake API, local saved-success or current-page aggregate can substitute for it.

## Implemented Contract

The existing report and export routes now serve `account-sales`, `product-profit` and `waiter-sales`. All 18 report kinds offer the supported five periods. The existing dashboard overview is not sent unsupported quarter/year requests. The three new financial kinds remain absent for managers; platform reports require a selected restaurant.

Detail actions read positive, bounded IDs from explicit server columns, never from a generic row key. Session, legacy order, product and waiter filters are sent back to the same authorized endpoint. `DataRestaurantId` restricts data inside the original authorized scope; it does not replace `RestaurantId` or change the parent timezone. Nested waiter-to-account-to-sale actions preserve the actor, payment, period and effective hour filters. Detail count, metrics, paging and export remain server projections, not client sums.

Actual successful payment method IDs and recorder IDs are rendered separately from the sales waiter. Cash/POS filtering never apportions sales amount. Unknown historical cost/profit and waiter fee values remain incomplete, not zero. No fee ledger or wage payout is synthesized.

Selected-restaurant reports omit `DayStartHour` so the server uses its persisted setting and return the actual effective hour. All-restaurants reports expose a separate explicit global hour. Editing reuses the existing restaurant full PUT and existing verified edit access; no new financial write permission or endpoint is created. Versions remain canonical decimal strings, including values above JavaScript's exact-integer range. Old responses without setting metadata do not get an invented setting control.

After a conflicting or uncertain setting save, the draft remains visible and repeat submission is blocked. The user can read the current setting/version and explicitly accept that version before saving again. A matching readback is not claimed as proof that the original entire form succeeded. There is no automatic POST/PUT retry or invented UUID guarantee for that existing full PUT.

## P2 Review Follow-up

- The restaurant editor accepts the current report-day hour and version together. The draft stays intact and the next PUT compares against that accepted hour. Re-selecting the original 03:00 after a conflict with the newly accepted 04:00 now sends 03:00 and the accepted revision. A confirmed readback matching the draft does not resend the report-day mutation as part of the explicitly retried form.
- Detail and CSV requests use the displayed response dates and effective hour, without replacing the report's authorized restaurant context. Day/week/month requests become the existing explicit date-range request for details and export; quarter/year preserve their period and send the exact calendar bounds. Annual buckets and all-history never-sold behavior are unchanged. Detail rendering rejects a response with different bounds or timezone.
- The final follow-up build passes 321 compiled-app browser checks / 36 screenshots, including conflict readback, reselect-and-reload, and day/quarter/year rollover. The previous 94 report browser regressions, 46 report contracts, 103 payment contracts, 37 auth checks, and 3822 locale keys also pass. These frontend checks use synthetic data; the third P2 (account receipt labels) belongs to the backend follow-up. Independent closure is not claimed.

## Verification

TypeScript (the repository's lint command) and the production Vite build pass. Vite retains the existing SignalR dependency annotation warnings. `git diff --check` passes. No dependency or lockfile changes were needed.

The new contract suite checks 46 cases: optional legacy setting fields, strict string versions including maximum Int64, bounded actual-column detail IDs, recorded-method parsing, financial options and annual buckets. Existing payment contract and authentication recovery suites pass 103 and 37 cases. Locale verification passes 3822 nonempty matching AZ/EN/RU keys; the 21 new keys / 63 values match the backend handoff without changing existing values.

The final new compiled-app browser suite passes 288 checks / 36 screenshots: all 18 kinds and five periods, method/recorder presentation, global-to-detail request scope preservation, session/legacy-order/product/waiter drilldowns, nested filter retention, CSV request scope and displayed effective hour, native modal inert/focus/Escape, stale detail responses, role gates, selected/global report hours and setting conflict/uncertain-result readback/reload. It captures AZ/EN/RU, 320/390/1440, light/dark layouts. Existing V2 report regressions pass 94 checks / 18 screenshots on the final build. Manual-payment regressions pass 342 checks / 22 screenshots before the last report-only CSV-hour binding; manual-payment source was unchanged. The running loopback preview separately passes four HTTP/browser checks.

Acceptance evidence is deliberately split: frontend covers S02/S05/G02/W02 presentation, T01 controls and request wiring, T03 recovery/reload, T05 global context, A01 visible gates, A02 export requests and A03 late-response isolation. SQL financial truth, distinct account counts, date boundaries, cross-tenant enforcement and full export contents require the backend PostgreSQL tests. The 27-case acceptance definition is not relabeled as 27 executed end-to-end cases.

The browser APIs, identity and financial records are synthetic. There is no combined real backend/browser run for this follow-up, production JWT/security proof, bank/card/provider action or real money. Backend reports its own separate actual PostgreSQL/migration verification. The existing local Desktop API and Docker clone were not used or changed.

Local preview: `http://127.0.0.1:5325/admin?view=reports`, synthetic fixtures only. Existing occupied preview ports were not stopped or reused. Browser results and screenshots are outside Git under `dem/tmp/reports-160-completion/`; the exact source manifest is under `dem/work/reports-160-completion/frontend-manifest.json`.

## Worktree

`feat/reports-160-completion-ui`, isolated from the Desktop checkout and CTA worktrees. The baseline is `9e8f53886f2ab8bf49a463784226b323f41940b3`. No stage, commit, push, merge, deployment, production data, real money or Trello mutation is authorized for this follow-up.
