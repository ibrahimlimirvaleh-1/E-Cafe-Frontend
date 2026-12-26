# #160 Closed-Sale Corrections

This worktree starts from the 38-file commission frontend snapshot. The original commission worktree and Desktop Git Changes are left unchanged.

The confirmed policy applies to an audit-backed correction of an incorrect or duplicate closed sale. A correction appears separately in the reporting period when recorded and retains its association with the original sale and account. Neither the original sale nor its period is rewritten. An ordinary refund for real service is not a correction and does not change the waiter's earned commission.

## Acceptance Cases

| Case | Expected report evidence |
| --- | --- |
| December contains a 120 AZN sale and 6 AZN commission. A January correction removes a duplicate 20 AZN sale and its 1 AZN commission. | December remains 120 / 6. January has a separately identified -20 / -1 correction linked to the original account and sale. The server's corrected account totals are 100 / 5. |
| Original and correction occur in the same reporting month. | Both entries remain distinguishable; only the server supplies the resulting period and account totals. |
| Correction is recorded around local midnight with a nonzero reporting start hour. | The server assigns it using the restaurant reporting time zone and day start. The UI does not derive a period from the browser clock. |
| A selected waiter, restaurant, period or page changes; detail or CSV is requested. | The original authorization and applicable filters remain in force. Existing displayed report bounds are pinned for CSV. Detail uses the original record identifiers from the server. |
| The original rate was 0%, or the historical commission basis is unavailable. | A recorded zero is distinct from unavailable information; the browser never infers a current or historical rate. |
| Ordinary service refund or duplicate correction submission. | No additional adjustment is manufactured by the frontend. Deduplication and audit history are server-owned. |

## Implemented API Boundary

The authorized owner/platform report and CSV use the existing dashboard route with `kind=sales-corrections`, real mode and the server's waiter options. Source IDs are explicit columns, not parsed from opaque row IDs. Account detail uses the original restaurant as a data filter without changing the reporting calendar. It pins the displayed dates and effective hour, and presents optional all-time account totals separately from period results. The original-order action keeps the existing verified profile permissions. Existing sales and commission views show adjustments and net values only when supplied by the server; the browser does not sum them.

Commission row amounts, totals and annual buckets use up to six fractional digits (minimum two) so the CSV values `0.005 + 0.005` can be shown beside the 0.01 total without rounding each row to 0.01. Ordinary sale and payment formatting is unchanged.

The existing manager order detail offers an accounting correction only after the closed-order context and scoped Manager/ManagePayments eligibility. The form asks for type, line, quantity and reason, then explicitly confirms. It neither invokes a refund endpoint nor recalculates the amount. The submitted body and UUID are kept in the current login's tab storage before the write. An uncertain result is resolved by the exact receipt endpoint; retry is explicit, reuses the same input, and requires a fresh matching remaining quantity. Stale remaining quantity is not silently accepted. The source order, receipt and provider refund remain independent.

The frontend browser checks use compiled UI with synthetic responses; the backend's transaction, historical amounts, audit and database tests are separate evidence. No live writes, commit, push, or deployment are part of this work.
