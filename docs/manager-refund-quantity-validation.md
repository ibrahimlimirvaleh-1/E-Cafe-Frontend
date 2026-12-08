# Refund Quantity Feedback

## Scope

- Branch `fix/manager-refund-quantity-validation`, based on refreshed `origin/dev` at `418aa57`.
- Worktree: `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/manager-refund-quantity-validation/E-Cafe-Frontend`.
- The existing manager-refund worktree was clean at `7b2db6c` and is unchanged. Other worktrees and their source changes were not edited.
- This is form feedback, not a bell/SignalR/Telegram notification. No API/DTO, finance, permission, idempotency, recovery or session behavior changes. No new design or workflow is introduced.

## Behavior

- `managerRefundQuantityError` is the shared stateless rule used by inline feedback and `managerRefundSelection`/draft validity. Whole-number format, safe-integer bounds and the server's available quantity remain mandatory.
- Only a selected, available line shows feedback. Empty, zero, negative, fractional, nonnumeric/unsafe values explain the whole-number requirement. Above-limit values show the actual server limit. A disabled zero-limit or unselected line has no spurious error.
- The entered value is never silently clamped. The disabled review action remains disabled until the error is corrected. Changing back to a valid quantity clears feedback; deselecting also clears feedback. The existing entered-item counter semantics remain unchanged.
- Inputs expose `aria-invalid` and a stable, unique `aria-describedby`. Each line has an existing polite, atomic status region so updates can be announced without moving focus. No focus effect depends on quantity input.
- Error text uses the existing theme error token, wraps beneath its product row, and does not overlap mobile/desktop controls.

## Localization

The handoff `docs/manager-order-refund-ui-messages.json` now has 88 keys per language. The backend chat accepted these exact strings, including the double-brace frontend interpolation form:

| Key | AZ | EN | RU |
| --- | --- | --- | --- |
| `ui.managerRefund.quantityExceeded` | Bu məhsuldan maksimum {{count}} ədəd geri qaytara bilərsiniz. | You cannot refund more than {{count}} of this product. | Нельзя вернуть более {{count}} шт. этого товара. |
| `ui.managerRefund.quantityInvalid` | Müsbət tam ədəd daxil edin. | Enter a positive whole number. | Введите положительное целое число. |

## Verification

- Refund contracts/recovery/selection/model/locales: 494 checks passed after the quantity refactor.
- Refund browser suite: 573 checks passed, including the pre-existing regression cases plus all three languages, 320/390/1440, light/dark, invalid quantity ranges, stable error IDs, focus retention, deselect, zero-limit rows and corrected continuation. Invalid input sends neither quote nor create; valid correction sends one quote, not a refund.
- Eighteen additional quantity-error screenshots plus the original 48 are generated under `dist/manager-refund/`. Desktop AZ/light and mobile RU/dark were visually inspected. Automated overflow/action sizing checks also run. Review reproduced a cascade regression where the general input border overrode the invalid border; the scoped invalid selector now wins, and 18 computed-style checks verify its error color across languages, widths and themes. Live-region DOM semantics were checked; a physical screen reader was not exercised.
- Existing workspace contract 393, item cancellation contract 127, stock contract 108 and auth-refresh race 37 checks passed.
- TypeScript/Vite build and 2814-key AZ/EN/RU parity checks passed. The existing SignalR PURE annotation and bundle size warnings remain.
- All browser HTTP/WS is mocked. No production authentication, database operation or real payment/refund was performed. No backend source was edited here.
- Local synthetic preview: `http://127.0.0.1:5253/admin/orders/1048/refund?restaurantId=1`, started with the existing `manager-refund-preview.mjs --mock` and `PORT=5253`. Root HTTP 200 and an over-limit warning were verified in Chrome. Its first sample line has a server limit of 2; entering 3 demonstrates the warning. It has no upstream proxy and cannot make real financial operations.
- The original feedback change was published as `20ec658`. The follow-up refactor described below is uncommitted; its index remains empty.

## Quantity refactor — 2026-12-08

- Refactor baseline: `20ec658144de98c73c7606474455737654fe2956`, on the existing `fix/manager-refund-quantity-validation` branch.
- `managerRefundQuantity.ts` owns positive whole-number parsing, error selection and the entered-item counter. Counting no longer passes an artificial maximum into the limit validator. Above-limit entered values still contribute to the displayed count; validation continues to block review.
- `ManagerRefundQuantityField.tsx` owns the input and its live error region, using the existing theme classes and shared validator. Its props and error key union each have their own named type file.
- `managerRefundSelection` uses early returns for empty, duplicate, unknown and invalid selections, preserving the sorted request body and the existing export. No API, permission, financial, recovery or localization contract changes were made.
- Responsive browser assertions are grouped in a named helper. Six additional contract cases cover duplicate numeric ID aliases, request ordering, empty totals, invalid totals and over-limit entered-count semantics.
- The main backend checkout remains on unrelated reservation work. The companion backend refactor uses the existing `fix/refund-quantity-feedback` branch in `C:/Users/mirvaleh.ibrahimli/.codex/worktrees/refund-quantity-refactor/E-Cafe-Backend`, based on `7626e5e29a0f239dd7a9ed94c1c103302526f69e`.
- No commit, push, merge or deploy has been performed for this follow-up. Separate human approval is required after its final review summary.
## Companion backend refactor

- Refund localization contracts were moved out of the business-policy tests into `OrderRefundLocalizationTests.cs`; API error messages and UI message completeness now have separate checks, preserving the original assertions.
- `OrderRefundLocalizationFixture.cs` supplies the real bundled `TranslationBootstrap` and `TextLocalizer`. Each localizer gets an independent request-context accessor, without static/global HTTP context or culture. A regression case creates AZ/EN/RU localizers together and verifies that their language contexts remain independent.
- `ManagerRefundQuantityLocalizationTests.cs` reuses that fixture for the existing ten real interpolation/text/placeholder cases. Each named class has its own file. Backend resource texts, runtime API and financial behavior are unchanged.
- Source-built Release focused suite: 142 passed, 0 failed, 0 skipped. Release solution build: 0 warnings, 0 errors. Backend/frontend/handoff parity remains exactly 88 refund keys per language.
- Frontend source hashes from the preceding 573-check browser run were revalidated; its 494 contracts were rerun. The browser/build results apply to the same unchanged frontend code. Only this handoff documentation was updated afterward.
- Both refactor packages remain uncommitted with empty indexes. This is not approval to commit, push, merge or deploy.