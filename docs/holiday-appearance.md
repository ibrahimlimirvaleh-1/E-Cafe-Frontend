# Manual holiday appearance

## Scope and source

- Current review checkout: `C:/Users/mirvaleh.ibrahimli/Desktop/E-Cafe-Frontend`. The original implementation worktree is preserved.
- Branch: `feat/holiday-appearance-local-ui`.
- Base/HEAD: `83a8acadf46834567f4c6f353537cc857a0c5c48` (updated dev, including the completed campaign-discovery feature).
- Approved design: `ecafe-holiday-admin-v2/handoff.txt`, its 16-preset `holidays.json`, and holiday-motion-v2 art direction. UX source/prototypes were not modified.
- Manual global admin selection only. No calendar, scheduler, holiday dates, popup, notification, upload, campaign, reservation, stock, payment or permission expansion.
- Initial absent setting is off; no real setting was written or overwritten. No commit/push/merge/deploy or production API/DB mutation.

## Admin behavior

The route `/admin/appearance/holiday` and sidebar link require the actual PlatformAdmin role (1), not the generic AdminRoleIds group. The page also checks the verified current profile. Backend live global-role/session/device/MFA checks remain authoritative; the frontend does not grant or bypass them.

The three optgroups contain all 16 known server keys. A false setting may retain a selected theme; true requires a valid preset. Labels, selected-theme summary, draft preview and saved-setting view are separate. Initial read failure does not fabricate a saved off state. Native controls, explicit save/reset, required-field aria linkage, focus and status announcements are provided. Local draft changes do not change public state.

PUT uses only `{enabled,presetKey,expectedRevision}`. No auto-401 replay or auth-session side effects are introduced. Acknowledgement must match the requested values and a valid revision. Conflict/unknown results block a further write until explicit GET reconciliation; the draft is retained and compared to the latest saved state. Reset is explicit. Late results after session revocation/navigation cannot announce success in another scope.

## Public behavior and refresh

Only the catalog root gets the effective theme. Other public routes, auth/connection-error pages, staff, payment and ordinary admin screens receive no seasonal animation. The admin appearance page has an intentionally bounded preview only. The main logo is unchanged; a small static accessible seasonal icon sits beside it on the themed catalog.

The hero is a full-width photo band, desktop text over a left-side dark overlay, mobile photo above text. Particles are clipped away from desktop copy and CTAs. Six shared photo families implement the 16 presets. Localized headings/names are presentation data, not new API fields or date rules. Missing config/image failures preserve the ordinary heading and usable catalog.

The public setting is independent of catalog/filter/reservation loading. A visible catalog rechecks every 60 seconds. Focus/visibility revalidation is throttled; hidden tabs issue no periodic config requests. In-flight reads are aborted when leaving/hidden. Successful admin save posts only `{revision}` on `ecafe.holiday.revision.v1`; it is a re-read hint, not an authority to apply a theme. No new hub/SSE connection or auth data is broadcast.

The local in-memory cache keeps at most five minutes from the last `current` response. `stale`/`unavailable` cannot renew that timestamp; a stale response without verified local history fails soft to the ordinary view. Lower or contradictory same-revision responses cannot replace a newer accepted value. Expiry removes the old decor. No persistent config cache is written. This is not a promise of instant updates across server instances: server freshness and visible-tab polling are bounded separately.

User pause is a separate local presentation preference. Reduced-motion always wins and removes particle motion; hidden tabs pause all decorative animations. Mobile uses four particles, desktop at most eight, with a small extra light string for New Year. CSS animations use transform/opacity; there is no application per-frame JavaScript loop. No audio or fireworks are included.

## API

- Admin GET/PUT `/api/v1/platform/appearance/holiday`.
- Admin data: `{enabled,presetKey,revision,updatedAt,presetKeys}`; required PUT fields include nullable presetKey.
- Public GET `/api/v1/public/appearance/holiday`: `{enabled,presetKey,revision,freshness}`.
- Public disabled always has null presetKey; unavailable is false/null/null.
- UTC metadata accepts both `Z` and DateTimeOffset's `+00:00` representation.
- SiteHolidayInvalid (5166), SiteHolidayChanged (5167), existing 401/403 behavior; strict no-store reads and writes.

## Assets and cost

Only the six approved optimized JPEGs were copied, byte-for-byte, from the two UX output asset directories. No demo restaurant records, base64 payloads, prototype controls or original PNGs were copied.

| Family | Bytes |
| --- | ---: |
| floral | 49,783 |
| national | 61,099 |
| newyear | 86,477 |
| novruz | 109,070 |
| qurban | 80,201 |
| ramazan | 66,326 |

Off-state browser verification observes zero decorative image requests and no HolidayHero JS request. Active public views request only the selected family's JPEG. The shared active hero chunk is about 1.79 kB gzip JS plus 1.56 kB gzip CSS; the admin page is separately lazy-loaded. Existing app-wide large-bundle/SignalR annotation warnings remain and were not hidden or refactored away.

Frame samples are recorded in `screenshots/result.json`: 90 rAF intervals each, 320px local headless Chrome, off/active and active with 4x CPU emulation. The final run was approximately 60 FPS with median 16.7 ms in all three samples. This is a short synthetic browser measurement, not a physical-phone, cellular-network, sustained thermal or cross-device guarantee. Mock transport timing is not presented as real production loading latency.

## Verification

| Check | Passed |
| --- | ---: |
| New whitelist/API/cache/locale/deadline contracts | 484 |
| Final built-app holiday browser checks | 296 |
| Campaign-discovery contracts | 165 |
| Campaign-discovery built-app browser | 130 |
| Catalog-filter contracts | 196 |
| Catalog-filter browser | 266 |
| Catalog visual/focus/loading regression | 95 |
| Auth refresh races | 37 |
| Realtime token contracts | 18 |
| Tenant-boundary browser | 33 |

Build, lint (`tsc -b`), diff check and AZ/EN/RU parity passed (3319 matching keys). The i18n audit retains 46 pre-existing literal candidates in other files; there are no candidates in the new holiday components. New handoff: 74 keys / 222 exact language values, no existing key changed; backend sync was independently confirmed.

The final targeted package includes all 16 selections, three groups, draft/saved differences, off/on/change/reset, disabled required state, pending double-click, reload, cross-tab revision re-read, 409, unknown-applied reconciliation, read failure, 401 no replay, unauthorized roles 2-6, revocation/late-write and public route ABA. Public checks cover six families, active-only assets, motion/pause/reduced/hidden, 60s throttling, cache expiry, image failure, 320/390/1440 light/dark, AZ/EN/RU and 200% CSS zoom. Thirty-two feature screenshots were inspected; a container-responsive fix prevents preview clipping at zoom. The final required-field aria-only change was verified by the last build/typecheck and targeted package; the wider regression runs covered unchanged auth/data logic.

All frontend browser APIs are synthetic route mocks. The running preview separately passed real loopback HTTP/Chrome rendering without route interception. No combined real frontend/backend E2E is claimed. Backend persistence, real PostgreSQL, MFA and broader regression evidence is in the Backend chat/report, not counted as frontend tests.

## Preview and frozen artifacts

- Admin: `http://127.0.0.1:5291/admin/appearance/holiday`.
- Public catalog: `http://127.0.0.1:5291/`.
- Start: `node scripts/holiday-appearance-preview.mjs --mock` (PID 22740 at verification).
- Default mock state is off. Preview saves affect only in-memory synthetic state and reset when that preview process restarts; there is no upstream API. Optional SignalR transport is not hosted by the preview.
- HTTP 200 and actual Chrome rendering were verified for the initial admin controls and ordinary off-state catalog; that verification performed no write.
- Screenshots: `C:/Users/mirvaleh.ibrahimli/Documents/Codex/2026-07-20/dem/work/holiday-appearance/screenshots/`.
- Actual preview screenshot: same task directory, `preview-admin-initial.png`.
- UI handoff: `docs/holiday-appearance-ui-messages.json`.
- Exact frozen file/SHA256 manifest: same task directory, `frontend-manifest.json`.

The previous 10 session-restore files and three old D button files are preserved by independent SHA256 comparison. This review edits only the authorized holiday package in the Desktop checkout; other worktrees are preserved. The index is empty; this feature remains uncommitted.

## Admin request deadline review fix

Admin GET and PUT now have a bounded transport deadline through withHolidayAdminDeadline; the public read timeout is unchanged. The default is 15 seconds. Build-time VITE_HOLIDAY_ADMIN_REQUEST_TIMEOUT_MS accepts integer milliseconds from 1000 to 120000; missing, malformed or out-of-range values use the default. This controls client waiting only and does not claim to roll back a server commit.

The deadline aborts a per-request derived signal and races the response promise, including a transport that fails to settle after abort. It leaves the caller's session/lifetime signal intact. The existing page therefore clears busy, shows readFailed for GET or unknown for PUT, retains draft/saved separation and requires explicit GET reconciliation before another PUT. No automatic write replay occurs. Unmount/session cancellation still cancels the derived request, clears its timer and produces no UI message in another scope. Late old success/failure cannot affect a newer read/write.

Regression proof: the new held-GET test failed on the pre-fix built UI. The corrected build passed 38 new held-GET/held-PUT/late-response/revocation browser checks (included in the 296 total), plus contracts for noncooperative transports, caller cancellation, timer cleanup and configuration bounds. All 484 holiday contracts, 296 built-app browser checks/32 screenshots, TypeScript/Vite, 3319-key i18n verification, 37 auth races and 18 realtime-token contracts passed. Existing PURE and bundle-size warnings remain. Earlier broad browser counts above are implementation evidence, not newly rerun broad-suite claims.

Browser traffic is synthetic HTTP/WS against the current Desktop build served by the test harness; no real setting was saved. The earlier 5291 preview information describes the original implementation preview, not a claim that its process was restarted with this Desktop fix. Real combined frontend/backend/auth/DB/Redis E2E remains unverified. No stage/commit/push/merge/deploy occurred; separate human approval is required.
