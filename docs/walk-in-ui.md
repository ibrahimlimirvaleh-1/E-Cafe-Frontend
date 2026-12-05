# Walk-in Table Sessions (#97)

## Scope

Branch: feat/walk-in-table-sessions-ui, based on dev at 21fe0ad83348d1712f9cb1714a35050af44375fe.
Only walk-in opening, closure, relevant UI integration, translations and tests are included. The separately approved general waiter-workspace redesign remains local and is not included in this commit. No backend file, secret, local environment file or generated artifact is included. Other worktrees are untouched.

## Flow And Contract

- Verified active waiter opens Masa ac from My Tables, chooses a suitable server-returned table for 1-100 guests, reads the restaurant-timezone departure deadline and explicitly confirms guest consent.
- GET /restaurants/{restaurantId}/table-sessions/walk-in/tables uses peopleCount, pageNumber and pageSize=20; responses are validated and paginated.
- POST /restaurants/{restaurantId}/table-sessions/walk-in sends only requestId, tableId, peopleCount, expectedMustVacateAt and customerConsent=true.
- Opening status 7001 enters the existing New Order screen. Replaying a closed 7002 session refreshes the list without opening new order composition.
- Own waiter closure: bodyless POST /restaurants/{restaurantId}/table-sessions/{sessionId}/complete-walk-in, ManageOrders.
- Manager closure: bodyless POST /restaurants/{restaurantId}/table-sessions/{sessionId}/complete-walk-in-for-restaurant, ManageReservations.
- Owner walk-in closure is hidden as requested. Existing reservation-backed owner actions remain unchanged.
- Existing bill checks, debt, unserved orders, pending payment and refund/review guards remain authoritative on the server. Existing order, stock, serving and simulated-payment flows are reused; cashier redesign #117 is out of scope.

## Retry And Session Safety

- Single-flight opening stores an immutable whitelisted payload and UUID before sending. Network/timeout/5xx/429 or invalid success responses retain it for explicit same-request retry. No POST is retried automatically.
- sessionStorage records only the request and timezone, scoped to user, restaurant, session ID and version. Tokens, cookies, passwords and customer identity are not stored there. Reload restores the pending form, not a mutation.
- Definitive rejections reset selection/consent and refresh availability. Changed table/count/terms need a new UUID. Errors 5125-5128 and 5018 are identified by stable codes/names, not translated prose.
- An existing session replay may return an approved earlier effective deadline. Later deadlines, changed identity, unexpected status and wrong scope are rejected without silently accepting new terms.
- Auth epoch/profile scope, AbortController and mounted-owner guards discard stale results. Native two-tab logout/new-login checks ensure an old result cannot navigate or clear a new session.
- Closure retry is explicit and idempotent; no frontend uncertainty handling bypasses server bill guards.

## Localization And Tests

docs/walk-in-ui-messages.json contains 29 AZ/EN/RU keys (87 texts). The backend chat confirmed exact central-catalog integration. Contract tests check local alignment.

The staged snapshot independently passed TypeScript, Vite build, i18n validation, 154 walk-in contract assertions and 213 mocked walk-in browser assertions, plus the existing waiter-workspace, stock-reservation and realtime/cancellation regressions. Browser coverage includes consent, pagination, conflict/terms failures, exact replay across reload, role/global-claim differences, two-tab stale response isolation, bill guards, manager closure and the full order/send/serve/simulated-payment/close flow. Modal visuals cover three languages, four viewports and two themes.

All browser HTTP/WebSocket traffic is intercepted with fake credentials. No production operation is performed. Build has existing large-bundle and SignalR PURE-comment warnings.

Backend test execution belongs to the backend chat: latest reported 86 real PostgreSQL and 98 focused tests passed; its full non-PG run also reported one flaky kitchen-notification localization failure and separate-Redis skips. That full backend suite is not claimed all-green here.

## Local Preview

http://127.0.0.1:5247/ is the existing local development preview with pending local design changes; it is not the standalone commit snapshot. Authenticated use requires a compatible localhost:8080 backend. Snapshot browser tests require no backend. Screenshots and build output are ignored artifacts.

One existing cancellation smoke assertion observed stale UI immediately after an asynchronous conflict refresh in the first run; an isolated rerun passed without source/test changes. This does not establish a universally green or non-flaky full suite.
