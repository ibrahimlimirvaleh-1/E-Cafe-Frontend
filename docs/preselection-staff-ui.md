# Preselection And Staff Presentation Fixes

Source verified on 2026-12-14. Commit/push was subsequently authorized for this
feature branch only. No merge, deployment or production API/DB/payment/stock
operation was performed.

## Location

- Branch: `fix/preselection-staff-ui`.
- Base: `308021f598285a65c80f7360670aae549296faee` (updated `origin/dev`).
- Checkout: `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/preselection-staff-ui/E-Cafe-Frontend`.
- Scope review started with an empty index. The previous customer UI commit is
  included in the base; the feature commit is recorded in Git history.
- Previous Desktop work and the three dirty D/button files in the separate
  `reservation-preselection-e2e` checkout were not edited or staged.

## Changes

1. Selection history version/date use a wrapping flex heading with an explicit
   horizontal/vertical gap. Mobile and desktop bounding rectangles are tested.
2. `ui.orderConversion.consentStage` now says customer confirmation, without the
   internal B-phase name, in AZ/EN/RU.
3. Decorative photos come from the existing public menu GET, mapped by exact
   restaurant/item ID. The provider shares one photo batch across customer
   A/B/C views; staff conversion uses one photo batch alongside the waiter's
   pre-existing ordinary order-menu read. There are no per-line metadata calls.
   Only image URLs enter the photo context. Accepted names, quantities, notes,
   prices, totals, signatures, revisions and idempotency bodies are untouched.
   Missing/deleted/broken/unsafe images keep a fixed-size neutral placeholder.
   Optional photo reads are abortable and cannot refresh/expire a healthy auth
   session on 401/403. No fake demo/stock image is substituted as a product photo.
   Existing ordinary menu fallback behavior is unchanged.
4. When the matching order card is visible on the waiter page, it owns dispatch;
   the conversion panel does not render a duplicate Send command. Without that
   card, the existing standalone conversion send/retry path remains available.
5. Active kitchen work lines show only positive remaining quantity and name,
   without cancellation auxiliary counts. Decision details, waiter/customer
   order lines, billing and historical cancellation quantities are preserved.
   Historical notification-focused kitchen tickets retain their original
   quantity history. An abnormal all-zero active ticket displays a no-work
   message and no preparation command; server order pagination/counts are never
   fabricated from client-visible product counts. Nonempty free products remain.

No backend DTO, entity, migration, permission or business API change is needed.
Public menu metadata is not a proxy for additional staff privileges. Stock
reservation, consumption, cancellation/refund and financial rules are unchanged.

## Localization

Exact delta: `docs/preselection-staff-ui-messages.json`.

- Updated existing key: `ui.orderConversion.consentStage`:
  AZ `Müştərinin təsdiqi`; EN `Customer confirmation`; RU `Подтверждение клиента`.
- New key: `ui.kitchenQueue.noRemainingProducts`:
  AZ `Hazırlanacaq məhsul qalmayıb.`; EN `Nothing left to prepare.`;
  RU `Нет товаров для приготовления.`.

The original 57-key conversion handoff is also updated consistently. There are
no further copy changes. Backend localization synchronization is separate;
frontend files do not modify the backend checkout.

## Verification

All browser business requests use synthetic local HTTP/WS. No production API
or real payment/refund/stock data was used. This is UI/contract regression QA,
not a new real-backend end-to-end or bank/provider verification.

TypeScript/Vite build and repository lint (TypeScript) pass. Existing SignalR
PURE annotation and large bundle warnings remain. I18n verification passes
3133 matching nonempty AZ/EN/RU keys and placeholders. `git diff --check` passes.

| Contract/auth script | Assertions passed |
| --- | ---: |
| Staff presentation/photos (new) | 27 |
| Preselection setting | 211 |
| Saved selection | 274 |
| Arrival offer/consent | 335 |
| Conversion | 285 |
| Initial reservation selection | 189 |
| Stock reservation | 108 |
| Partial item cancellation | 127 |
| Manager refund | 494 |
| Auth refresh races | 37 |
| Realtime token | 18 |
| Customer preselection | 282 |
| Total | 2387 |

| Browser script | Assertions passed | Capture operations |
| --- | ---: | ---: |
| Conversion, photos, single Send | 516 | 86 |
| Selection, version/date gap | 311 | 58 |
| Arrival offer/customer photos | 554 | 84 |
| Partial item cancellation | 277 | 38 |
| Total explicitly counted assertions | 1658 | 266 |

The separate kitchen queue workflow and kitchen recipe/stock workflow suites
also pass. Kitchen QA adds 26 queue screenshots (including historical focused
ticket) and 2 recipe/stock screenshots: 294 automated capture operations,
293 unique regression PNGs. The existing item-cancellation script reuses one
snapshot filename (38 captures, 37 files); its behavior was not refactored.
Additional loopback-preview desktop/mobile captures are separate.

Coverage includes 320/390/1440, AZ/EN/RU, light/dark, long text, real URL transport
and neutral missing/broken-image fallback, one photo batch independent of line
count, metadata 401/403/404/503 without logout/eligibility change, stale account
photo completion, existing profile ABA/recovery tests, immutable accepted terms
despite changed catalog prices/names, canonical and standalone Send, duplicate
clicks/reloads, stock shortage/retry, cancellation and active/zero/free kitchen
lines. Image transport fixtures are synthetic raster assets, not claims about
production product-photo contents. Production photos depend on valid published
menu image metadata; no photo URL or business record was invented.

Screenshot examples (relative to this checkout):

- `dist/reservation-selection/history-az-1440-light.png`
- `dist/reservation-selection/history-ru-320-dark.png`
- `dist/order-conversion/single-send-photos-az-1440-light.png`
- `dist/order-conversion/single-send-photos-ru-320-dark.png`
- `dist/kitchen-remaining-az-1440-light.png`
- `dist/kitchen-remaining-ru-320-dark.png`
- `dist/kitchen-history-focused.png`

## Preview

`http://127.0.0.1:5282/waiter/restaurants/1/sessions/55/orders`

Uses the existing `scripts/order-conversion-preview.mjs --mock --stock-ready`,
bound to loopback only. It has no upstream API. Synthetic conversion can leave
one local-memory order for inspecting the single canonical Send command. Empty
photo metadata correctly shows neutral placeholders in this preview. The mock
does not stand in for a production product catalog. Root/page HTTP 200 and actual
Chrome desktop/mobile rendering are verified.

## Task Manifest

33 source/test/catalog/doc files; env, credentials, dist, screenshots and
dependencies are excluded from the commit:

```text
.github/workflows/ci.yml
docs/preselection-staff-ui-messages.json
docs/preselection-staff-ui.md
docs/reservation-order-conversion-ui-messages.json
scripts/arrival-offer-browser-smoke.mjs
scripts/kitchen-queue-workflow-smoke.mjs
scripts/order-conversion-browser-smoke.mjs
scripts/preselection-staff-ui-contract-smoke.mjs
scripts/reservation-selection-browser-smoke.mjs
src/features/customerPreselection/CustomerOfferPanel.tsx
src/features/customerPreselection/CustomerOfferRows.tsx
src/features/customerPreselection/CustomerReservationProducts.tsx
src/features/customerPreselection/customer-preselection.css
src/features/orderConversion/ConversionPanel.tsx
src/features/orderConversion/ConversionTerms.tsx
src/features/orderConversion/OrderConversionEntry.tsx
src/features/orderConversion/order-conversion.css
src/features/orderConversion/types/ConversionEntryProps.ts
src/features/productPhotos/ProductPhoto.tsx
src/features/productPhotos/ProductPhotoContext.ts
src/features/productPhotos/ProductPhotosProvider.tsx
src/features/productPhotos/product-photo.css
src/features/productPhotos/productPhotoUrls.ts
src/features/reservationSelection/SelectionHistory.tsx
src/features/reservationSelection/SelectionRows.tsx
src/features/reservationSelection/reservation-selection.css
src/pages/staff/KitchenBoardPage.tsx
src/pages/staff/WaiterSessionOrdersPage.tsx
src/shared/api/ecafeApi.ts
src/shared/api/mappers.ts
src/shared/i18n/catalog/az.json
src/shared/i18n/catalog/en.json
src/shared/i18n/catalog/ru.json
```
