# Holiday Hero Image Framing

Branch `fix/holiday-hero-image-framing`, base `8b83b41b805954ffa38b3f43428dceae09e22341` (updated origin/dev). Existing Desktop and other worktrees are unchanged. No commit/push/deploy.

## Change

The public hero is much wider than the admin preview. Full-frame `object-fit: cover` therefore enlarged and vertically cropped the same photo differently. Both views now contain the natural-ratio photo against the right edge, with a dark background and soft left-edge blend. Narrow containers use a photo-ratio visual above the copy rather than a fixed 210px crop. Mobile removes the edge mask. No bitmap, preset, text, API, setting, cache, motion or permission logic was changed.

## Verification

Production TypeScript/Vite build and 484 holiday contracts pass. The final browser suite passes 376 checks and captures 36 screenshots, with image decoding/containment assertions for public/admin views, including the reported Victory Day photo at wide desktop and 390px dark layouts. Existing six photo families, AZ/EN/RU, 320px layouts, 200% zoom, draft/saved settings, role guards, error/conflict/unknown writes, pause/reduced-motion/hidden tabs and image failure remain covered. A previously immediate fallback count is now checked after the actual standard heading appears, avoiding a render-timing race without weakening the fallback assertion.

Browser output and screenshots are under `C:/Users/mirvaleh.ibrahimli/Documents/Codex/2026-07-20/dem/work/holiday-hero-image-framing/`; final result is `browser-final.log`. All HTTP/WS responses are synthetic; no real backend, database, or production save was used.

Mock-only preview: `http://127.0.0.1:5294/` (PID 39096 at verification). Its synthetic admin selected Victory Day through the real UI; public HTTP 200, photo decode and actual React rendering were verified. This setting affects only the local fixture process. Live site and existing preview processes were not replaced.

Task files: shared holiday CSS, the existing holiday browser smoke test and this report. Original photos and HolidayHero component have no diff.
