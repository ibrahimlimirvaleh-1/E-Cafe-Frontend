# Table panorama production CSP fix

Branch `fix/table-panorama-csp`, base `ac7cace45424ac12b40377ac57499db2dffcd64c` (dev containing the reviewed panorama implementation).

## Problem and evidence

Pannellum 2.5.7 loads its configured panorama using XMLHttpRequest. The application deliberately supplies an authenticated Blob object URL. The shipped development and production CSP allowed Blob images but omitted `blob:` from `connect-src`, so that extra local XHR was denied.

Read-only deployed checks returned HTTP 200 for the vendor JS/CSS and confirmed the missing Blob connect source in the document CSP. No live upload, permission/setting change or database mutation was performed. The currently accessible public metadata was empty, so this investigation does not claim a successful live private-media E2E.

A controlled actual Chrome test applied that same deployed CSP to valid synthetic admin preview media: one media GET, a connect-src Blob violation, no canvas, error UI and the vendor FileReader follow-on error. With only `blob:` added to connect-src, the same build/media produced one working WebGL canvas, no CSP violation and no page errors. Both cases made zero writes. The initial diagnostic run stopped on its expected vendor error; the subsequent comparison records both outcomes explicitly.

## Change

- Add only the local `blob:` source to `connect-src` in both shipped Nginx configurations.
- Keep every existing trusted endpoint, script restriction, object/frame ancestor restriction, authentication/authorization and authenticated media path unchanged. No wildcard or unrestricted HTTP/HTTPS connect source is added.
- Browser tests now serve the actual `nginx.prod.conf` CSP on the app document, covering the header missing from the former mock tests. They assert Blob reads work and an unrelated synthetic external origin remains CSP-blocked before transport.
- Contract tests inspect both shipped configurations; CI now executes those panorama/session/CSP contracts.

No runtime TypeScript/React, API, UUID/recovery/storage, upload policy, dependency, translation, backend or migration changed.

## Verification

- TypeScript and Vite production build PASS. Existing SignalR annotation/chunk-size warnings remain.
- 69 panorama API/session/CSP contract assertions PASS. The new same contract script fails against the original configurations (expected red result retained).
- 172 built-app mocked-HTTP Chrome/Pannellum WebGL assertions and 7 screenshots PASS with the shipped production CSP enforced. This includes public/admin/manager, loading/cleanup, unchanged role/session/UUID recovery and the six preceding refresh regressions.
- git diff --check PASS. No commit/stage/push/merge/deploy.
- Native Nginx/Docker executables were unavailable in the local shell, so local nginx -t/container checks were not run. The existing Linux Nginx PR workflow remains in place; no remote CI success is claimed.

Evidence is outside Git under `dem/work/table-panorama-production-csp/`, with the controlled comparison in `results.json`, contract red/green logs, build log and browser results. Browser APIs/auth/storage are synthetic; physical devices, live bucket/provider and combined live-backend E2E are unverified. Original panorama and other worktrees remain untouched.
