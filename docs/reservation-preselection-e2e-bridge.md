# Local Stage D browser/backend bridge

Runner: C:/Users/mirvaleh.ibrahimli/.codex/worktrees/reservation-preselection-e2e/E-Cafe-Frontend/scripts/reservation-preselection-real-e2e.mjs . This is a standalone Node/Playwright script, not a new product endpoint or rollout flag. Build the frontend first with relative VITE_API_BASE_URL=/api/v1 and no production env file.

## Verified test-host handshake

Backend test owns a loopback-only Kestrel host, GUID-named disposable PostgreSQL database, real business services/repositories and cleanup. The test-only HTTP facade binds existing route constants to those services; it is NOT production Program/MVC/JWT middleware. Production DTO/auth/route metadata has separate backend tests. Runner inputs:

- ECAFE_D_API_URL: bare http://127.0.0.1:<ephemeralPort> origin, not a remote hostname/proxy.
- ECAFE_D_RUN_ID: fresh backend-owned UUID for that isolated run.
- PLAYWRIGHT_MODULE/CHROME_PATH: local runtime paths, not business configuration.

Before any mutation the runner should GET a TEST-PROJECT-ONLY /__ecafe_d__/fixture endpoint and require exact runId, isolated=true and a GUID-tagged database name. A missing/mismatched proof fails closed. Production Program must not contain this route or test authentication.

Confirmed fixture JSON (test integration contract only):

```json
{
  "runId": "GUID matching ECAFE_D_RUN_ID",
  "isolated": true,
  "databaseName": "ecafe_stock_test_<GUID>",
  "restaurantId": 1001,
  "tableId": 1001,
  "peopleCount": 2,
  "reservedAt": "valid offset/UTC ISO timestamp for creation and arrival checks",
  "itemIds": [1001],
  "actors": {
    "customer": {"userId": 1001, "roleId": 5, "sessionId": "fixture DB session", "sessionVersion": 1},
    "waiter": {"userId": 1003, "roleId": 4, "sessionId": "fixture DB session", "sessionVersion": 1},
    "manager": {"userId": 1004, "roleId": 3, "sessionId": "fixture DB session", "sessionVersion": 1},
    "kitchen": {"userId": 1002, "roleId": 6, "sessionId": "fixture DB session", "sessionVersion": 1}
  }
}
```

Confirmed TEST-ONLY actor headers are X-Ecafe-D-Actor (customer/waiter/manager/kitchen key) and X-Ecafe-D-Run (run UUID). Test service accessors provide fixture identities, retaining live DB assignment/session checks. The browser runner synthesizes UI access-token/profile/bootstrap responses, but not business mutations or authoritative business reads. No real credential/token is used or logged. These headers do not exist in the product API.

Playwright intercepts the loopback UI origin to serve the built dist. Business requests are forwarded by real Node fetch to the verified host, and nonlocal browser requests are blocked. Only a synthetic shell SignalR handshake is supplied; real SignalR reconnect/delivery is NOT covered by this business-flow E2E. No .env.local or production Program startup is used. Contexts/browser close in finally; backend owns host/database cleanup.

## UI bootstrap allowed to be synthetic

These are peripheral, not business-state success responses: POST /user/refresh (fake UI JWT with fixture user/role/session/version/expiry); GET /profile (userId/name/surname/roleId/restaurantId,isActive,profiles,permissions); GET/POST localization/preference; dictionaries/{az|en|ru}; empty announcements/pending; notifications/paged and unread-count. SignalR may be absent with explicit reporting if the host does not provide it; no realtime guarantee would then be claimed. All business route responses below must come through real local HTTP and actual business services/DB.

## Existing business reads/mutations required

All have /api/v1 prefix, existing envelope `{data: ...}` and normal current-profile headers.

- Manager GET/PUT /restaurants/{rid}/reservation-preselection. Public GET /public/restaurants/{rid}/reservation-preselection. Test readiness candidate is production-equivalent policy code, not a bypass flag. Default setting remains off until the normal manager PUT.
- GET /public/restaurants/{rid}/menu: normal categories with items/current names/prices/availability from the fixture database; do not use an independent fake menu inconsistent with snapshot/offer services.
- GET /public/restaurants/{rid}/tables/availability?reservedAt=...: existing availability DTO including available tables, depositAmount and restaurantTimeZone/limited-seating metadata.
- POST /restaurants/{rid}/reservations: real atomic reservation+selection. GET creation request lookup and GET /public/reservations/{id}, /history, /late-arrival for the resulting detail screen. No initial selection is pre-seeded.
- A customer GET/PUT /reservations/{id}/preselection, /history and /requests/{UUID}; manager GET restaurant-scoped selection/history.
- Arrival/seating: GET /restaurants/{rid}/reservations/service or /reservations/{id} returns real workflow metadata. Use existing action code/endpoint/body from that response and normal waiter/manager authorization; do not invent a new arrive/seat business route.
- B customer GET /reservations/{id}/arrival-offer; POST /quotes and /consents; request lookups and /consents/history; assigned waiter GET /restaurants/{rid}/service/reservations/{id}/arrival-offer.
- Waiter GET /restaurants/{rid}/table-sessions/mine/{sid}; /table-sessions/{sid}/orders (paged) and /orders/{oid}; C context/create/lookup under /restaurants/{rid}/service/reservations/{id}/order-conversion.
- Separate POST /restaurants/{rid}/table-sessions/{sid}/orders/{oid}/send-to-kitchen.
- Kitchen POST /restaurants/{rid}/kitchen/orders/{oid}/accept, /start, /ready. No new progression route/status.
- Waiter POST /restaurants/{rid}/table-sessions/{sid}/orders/{oid}/serve.
- GET /table-sessions/{sid}/bill; POST /bill/checkout with existing Idempotency-Key; POST /bill/payments/{paymentId}/test-outcome {outcome:'Succeeded'} only for actual Simulation/IsTest payment; GET /payments/capabilities. Existing session completion uses the normal workflow/complete-service route once bill guards permit it.

The runner will exercise the new product UI, B customer consent and C waiter review/create/send. Existing arrival/kitchen/serve/simulation settlement can also be driven through their real role-scoped HTTP contracts when peripheral page fixtures are not provided; that distinction must be stated in the report. Payment and stock effects are verified by backend DB assertions, not by mocked counters or UI amounts alone.

The actual run does drive initial selection/B/C/send through the browser, with arrival/seating/kitchen/serve/Simulation settlement/completion over real HTTP. Checkout uses existing PaymentResponse.id, not a new paymentId field. Proof and synthetic-only response diagnostics go under ignored dist/preselection-real-e2e. Successful backend evidence: work/preselection-d-browser-final/preselection-d.trx, 2 passed/0 failed/0 skipped (browser flow and deterministic PostgreSQL receipt/context timestamp parity). This precedes the last UI-only final build; review should repeat against that frozen build.

Expected DB invariants: one initial reservation/revision1; no order/payment/stock reservation before C/send; one reservation-level conversion across repeated requests; exact accepted names/prices/quantity/notes; reserve only at send, consume only Preparing; final paid/settled bill and correct session lifecycle; no A/B history mutation or cross-tenant writes. Negative/race/rollback coverage can be separate real-PG tests, explicitly distinguished from the browser happy path.

## Safety

No production host, arbitrary remote URL, configured production connection string, external payment/email/Telegram gateway, seed into an existing database or new readiness/environment bypass. The backend owns DB lifetime. Test-only handshake/auth/UI bootstrap are disclosed synthetic pieces; a passing mocked-HTTP-only run is not full D E2E.

## Final review rerun

The final review used bundled Node24, final index-Bu_sX84e.js/index-CoKoh0wm.css, final backend account-before-schedule lock ordering, and a new owned loopback PG cluster. Browser flow plus deterministic consent timestamp test:2passed/0failed/0skipped, work/preselection-d-combined-release/preselection-d.trx in the Code Review workspace. The earlier proof above is historical. Existing test-only auth/HTTP facade and synthetic bootstrap/SignalR limits remain. Nothing was staged, committed, pushed or deployed.
