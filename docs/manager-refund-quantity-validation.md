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

- Refund contracts/recovery/selection/model/locales: 488 checks passed.
- Refund browser suite: 573 checks passed, including the pre-existing regression cases plus all three languages, 320/390/1440, light/dark, invalid quantity ranges, stable error IDs, focus retention, deselect, zero-limit rows and corrected continuation. Invalid input sends neither quote nor create; valid correction sends one quote, not a refund.
- Eighteen additional quantity-error screenshots plus the original 48 are generated under `dist/manager-refund/`. Desktop AZ/light and mobile RU/dark were visually inspected. Automated overflow/action sizing checks also run. Review reproduced a cascade regression where the general input border overrode the invalid border; the scoped invalid selector now wins, and 18 computed-style checks verify its error color across languages, widths and themes. Live-region DOM semantics were checked; a physical screen reader was not exercised.
- Existing workspace contract 393, item cancellation contract 127, stock contract 108 and auth-refresh race 37 checks passed.
- TypeScript/Vite build and 2814-key AZ/EN/RU parity checks passed. The existing SignalR PURE annotation and bundle size warnings remain.
- All browser HTTP/WS is mocked. No production authentication, database operation or real payment/refund was performed. No backend source was edited here.
- Local synthetic preview: `http://127.0.0.1:5253/admin/orders/1048/refund?restaurantId=1`, started with the existing `manager-refund-preview.mjs --mock` and `PORT=5253`. Root HTTP 200 and an over-limit warning were verified in Chrome. Its first sample line has a server limit of 2; entering 3 demonstrates the warning. It has no upstream proxy and cannot make real financial operations.
- Commit/push/merge/deploy were not performed; the index remains empty.
