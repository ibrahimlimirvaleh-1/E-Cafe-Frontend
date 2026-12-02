# Realtime token renewal

Branch: `fix/realtime-token-refresh`, based on `origin/dev` at
`6dc770767db8714e6d4164e083bcf2f2b9c34a08`.

## Problem

The hub enforces JWT expiry strictly. An HTTP profile request can still return
200 during the bearer handler's clock skew, so profile reconciliation alone
does not renew the expired token. The previous manual start loop reused it.

## Changes

- Prepare credentials before initial start and in SignalR's access-token factory
  (including automatic reconnect). Refresh known expiries within 30 seconds.
- Use the existing refresh single-flight, cookie lock and auth revision guards;
  credentials remain memory-only. No authentication endpoint contract changes.
- On transport loss, coalesce an authoritative credential check before profile
  reconciliation. Do not blindly refresh again after successful reconnection.
- Failed refresh attempts have a 30-second cooldown. Automatic reconnect has six
  delays (0/2/4/8/16/30 seconds), then manual recovery backs off 10/20/40/60 seconds.
  A connection stable for 30 seconds resets the manual backoff on disconnection.
  Online/visible recovery remains available; known-offline checks are deferred.
- Refresh 401/403 follows existing authoritative termination. Missing credentials
  or changed owner/epoch stops retry. Network/5xx does not clear a healthy session.
- A null refresh result can be stale work, not revocation: accept a fresh token
  already saved for the same session. Never let old work affect a fresh login.
- Another tab's cookie ownership does not disable a still-valid tab-local JWT.
  That tab can reconnect and receive notifications, but cannot refresh using the
  newer login's cookie. Its expired transport stops without revoking the new login.
- Tokens without a numeric expiry retain existing server-authoritative validation
  for legacy compatibility; transport-loss credential validation and bounded retry
  still apply. Current backend tokens include expiry. JWT decoding is not a trust
  decision: server authentication remains authoritative.

No backend, localization, UI layout, token storage or session-revocation policy
was changed. Existing role/profile and cross-tab boundaries remain in place.

## Verification

All HTTP/WebSocket browser traffic is intercepted locally with fake credentials;
no production login, refresh, mutation or deploy was performed.

- [x] Token contract: 18 deterministic cases, added to frontend CI.
- [x] Real SDK: 12 scenarios, StrictMode, near/expired token with profile 200,
  initial hub rejection, automatic/manual reconnect, 401/403 stop, network/503
  recovery, retry policy/backoff, two real pages sharing an HttpOnly mock cookie.
- [x] Existing realtime revocation: 27 cases, including roles 1-6 and profile ABA.
- [x] Auth refresh races: 37 cases; access profile rules: 20 cases.
- [x] True cross-tab logout: 46 cases; staff-profile browser regression: 46 cases.
- [x] Notification action races: 6 cases; tenant boundaries: 33 cases.
- [x] Order realtime suite: waiter/kitchen events and notification recovery.
- [x] TypeScript project build (also the repository's lint command), Vite build.

Total: 245 numbered cases plus the order realtime suite. Existing staff test now
expects one credential check on transport loss and no denial replay. Existing order
test mocks the current paginated notification contract, including page flags.

Run the deterministic test with
`node scripts/realtime-token-contract-smoke.mjs`. Browser tests accept
`PLAYWRIGHT_MODULE` and optional `CHROME_PATH`; run them from this worktree.
Production build emits the existing large-chunk and dependency PURE-annotation
warnings. No live backend integration was attempted; backend integration remains
separate from these mocked client regressions.

Previous reservation/preorder work stays in its original worktree. Commit and
push of this isolated fix were authorized separately. Merge and deployment are
not part of that authorization.
