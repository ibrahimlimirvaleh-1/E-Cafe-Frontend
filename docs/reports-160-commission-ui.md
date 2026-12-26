# #160 Waiter Commission UI

This is a separate frontend worktree layered on an exact copy of the core #160 follow-up; it does not edit the core worktree or its review manifests.

`Waiter service commission` is a distinct read-only financial report, not a change to sales by waiter. It uses the existing owner/platform dashboard report and export endpoints, with `kind=waiter-commission` and real mode. Platform administrators first select an authorized restaurant. Managers and other roles do not gain this report. The waiter picker uses only the server's scope-wide `filterOptions.salesWaiters`; it neither infers options from displayed rows nor carries in payment method, payment recorder or test-mode filters.

The table distinguishes serving time, which fixes the historical rate, from the paid account's closing time, which determines the commission period. It renders the server's rate, basis, commission and totals without summing page rows or deriving amounts in JavaScript. An explicit zero rate is rendered as 0%; missing historical snapshots are not counted as zero. The annual table labels quantity as recorded orders and amount as accrued commission. CSV keeps the visible period, reporting hour and waiter filter.

This report does not disburse wages, alter refunds or backfill rates. An ordinary refund does not reduce commission already earned for real service. An audit-backed erroneous-sale correction and its reporting period remain separate. Backend persistence, migrations and PostgreSQL tests are separately owned; frontend mock runs do not prove them or a deployed combined system.

The new AZ/EN/RU text handoff is in `reports-160-commission-ui-messages.json` and belongs to the separate commission backend resource.
