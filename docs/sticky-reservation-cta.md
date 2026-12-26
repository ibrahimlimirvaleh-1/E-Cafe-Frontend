# Sticky public reservation CTA

Base/HEAD: `9e8f53886f2ab8bf49a463784226b323f41940b3`; branch `fix/sticky-reservation-cta`. This frontend-only package follows the user's request to prepare the design first, then apply it. The previous public CTA and payment worktrees are preserved.

Design source: `Documents/Codex/2026-12-01/ecafe-ux-ui/outputs/ecafe-sticky-reservation-cta-v1/index.html` and `handoff.md`. The prototype was built and visually inspected before production code changes; 20 design checks and six screenshots passed.

## Behavior

The existing gold cover CTA remains visible at the top. Once it passes behind the sticky site header, a bottom panel exposes the same protected reservation link and exact date. Returning to the cover hides the panel. Desktop has a compact centered panel with the restaurant name; mobile uses a full-width 52px minimum action with safe-area spacing. Existing translation keys and gold styling are shared.

`ProfileReservationAction` owns the original link and its body portal. `useReservationActionVisibility` observes the original link against the current header size, discards superseded observer callbacks and cleans up on unmount. An rAF-coalesced passive-scroll fallback supports missing IntersectionObserver. Focus on the floating action returns to the original link when the original becomes available again.

The existing `data-feedback-bottom-surface` contract positions the #147 help launcher above the panel. While a modal is open the panel's controls/background are hidden, but obstacle geometry remains so the help launcher does not drop onto the booking action during dialog closure. Native dialog focus and inert behavior remain in the existing components. No helper/provider/auth code is changed.

The page reserves bottom room, the portal disappears on completed navigation, and route/scope remounts use the current restaurant/date. Guests keep the existing login/register return flow. Staff roles never gain this customer action. Render, hover and scroll do not prefetch booking routes/data or create a reservation. No backend/API/schema/permission/dependency/i18n key changes.

## Verification

- TypeScript `tsc -b` and Vite production build PASS; existing SignalR PURE-annotation and chunk-size warnings remain.
- `scripts/sticky-reservation-cta-smoke.mjs`: **322** built-app Chrome assertions, six screenshots. Guest/customer, AZ/EN/RU, 320/390/1440, reduced motion, dark/light, date preservation, no prefetch/writes, staff roles 1/2/3/4/6, real help dialog open/close clearance, focus transfer, resize, 200% CTA text and SPA restaurant transition with preserved scroll; observer fallback included.
- Existing profile/layout browser suite PASS; 80 screenshots cover tables/menu/photo/hours/inactive contract/login-return behavior.
- Existing bounded return-path contracts: 23 PASS; auth refresh races: 37 PASS; i18n: 3801 matching AZ/EN/RU keys.
- Final artifact root: `Documents/Codex/2026-07-20/dem/work/sticky-reservation-cta`. The loopback preview `http://127.0.0.1:5324/__preview/customer` uses actual built UI and synthetic auth/API only; `guest` and `manager` entries also exist. Design preview: `http://127.0.0.1:5323/?customer=1`.

During development, a visual review found the help launcher's brief modal-close overlap; preserving obstacle geometry fixed it and an explicit close/reopen assertion now covers it. Two earlier test expectations were adjusted to await completed lazy route rendering and to preserve the router's actual scroll behavior during an SPA restaurant change. Those earlier failed runs are retained in artifacts and are not claimed as PASS. The final scope checks current restaurant/name/date after navigation and verifies the original CTA returns correctly when scrolled to the top.

All business APIs/auth tokens in the new browser suite are synthetic. This is not combined real backend/customer-auth/reservation E2E, physical mobile or native screen-reader certification. No real records, server, DB, provider or previously running preview was mutated. No commit, push, merge or deploy is included.
