# Public Reservation CTA

Base: `0152784` (`origin/dev`). Branch: `fix/public-reservation-cta`. The Desktop checkout and earlier worktrees are not edited or switched.

- A single high-contrast gold reservation action now appears beside the restaurant title, on the cover. Mobile uses full width, a minimum 52px touch height, visible keyboard focus and normal reduced-motion behavior. Staff roles do not gain a customer booking action.
- Guests and customers both see it. The link still targets the existing protected reservation route; `RequireAuth` redirects guests to login. No reservation API write or early route/data prefetch is triggered by rendering the button.
- After customer login/registration, a bounded internal restaurant reservation target can be resumed, retaining its valid reservation date. Invalid/foreign/general redirects are rejected. Other roles' home navigation and admin MFA recovery remain unchanged. Login/register switching and login-page reload retain the history-state intent.
- Removed redundant positive contract copy on the public profile, login/register intro copy, the reviews subtitle, empty menu-description placeholders and the synthetic tracking navbar link. Inactive-contract warnings, real restaurant/content data, privacy/consent/financial disclosures, errors, validation and empty/loading states remain.
- Translation keys are retained for compatibility; no backend/catalog mutation is needed.

## Verification

TypeScript and Vite build passed, as did 23 bounded return-path cases, the existing 37 auth race cases and 3801 matching AZ/EN/RU translation keys. The updated built-app profile suite passed with guest/customer/manager roles (including a separate Russian guest run), six viewports, light/dark and long text; 80 screenshots were produced. It covers CTA placement, no prefetch, guest SPA login redirect, register/login/reload intent retention, successful synthetic customer return, date preservation, no reservation write, menus, tables/photos, working hours and the inactive-contract warning. API/auth data in that suite is synthetic, not server/E2E proof. The standalone HTTP preview also passed six desktop/mobile light/dark screenshots, visible focus and keyboard login navigation.

The separate real-local check was blocked before browser execution: the existing local backend returned HTTP 500 `InternalServerError` for `/health/ready` and `/api/v1/public/restaurants` both directly and through Vite. No backend, database, running service or user records were modified to bypass it. No real login or reservation mutation was performed.

Actual Vite source server: `http://127.0.0.1:5321/` (depends on that local backend). Working isolated preview: `http://127.0.0.1:5322/__preview/guest` (synthetic data only, no real API forwarding). Preview/runtime helpers and screenshots are outside Git under `dem/work/public-reservation-cta` and `dem/tmp/public-reservation-cta`.

No commit, push, merge, deployment or independent Code Review has been performed for this new task.
