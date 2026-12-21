# Axin V9 Brand Icon

The latest direct frontend request authorizes applying the agreed new icon.
The UX source is `outputs/ecafe-axin-optical-v9`, not the older coffee-cup icon or
the unrelated #147 help launcher. The design-phase README's earlier pending status
predates this implementation request.

The header now uses the provided, unmodified graphite/light and champagne/dark
SVG monograms without the old raster enlargement, color filter or cropping.
ECafe/ECafe Admin text, links and accessible names remain unchanged. The collapsed
sidebar retains its icon-only behavior. The existing missing-photo fallback now
uses the supplied 512px square icon, with a cache version and its existing contain
layout preserved. Browser favicons use the provided micro SVG geometry and native
color-scheme variants. No PWA, service worker or mobile-app manifest was invented.

Asset mapping from the UX exports:

- ecafe-mark-light.svg -> public/brand/ecafe-mark-light-v9.svg
- ecafe-mark-dark.svg -> public/brand/ecafe-mark-dark-v9.svg
- ecafe-icon-micro-light.svg -> public/favicon.svg
- ecafe-icon-micro-dark.svg -> public/favicon-dark.svg
- ecafe-icon-light-512.png -> public/ecafe-icon.png

The master SVGs and PNG have exact SHA256 parity with those exports. The two
favicon SVGs differ only in trailing whitespace and the final newline; their
micro geometry and colors are unchanged. The UX source files are not modified.
Header dimensions are fixed/responsive, rather than
changing with asset load or hover. No API, role, session, translation, review,
campaign, holiday or feedback operation behavior changes.

Focused verification uses the built app with mock HTTP authentication/data in
Chrome: 320/390/1440, light/dark, customer header, admin/sidebar, auth shell,
nonblank canvas pixels, asset decoding, accessible names, favicon paths and broken
image fallback. This does not certify OS bookmark icon caches or real API E2E.
Final test results and screenshots are recorded outside Git by the owner.

Implementation is isolated in `fix/ecafe-axin-v9` from current dev. Prior #147 and
other worktrees are preserved. This new icon request does not itself authorize
commit, push, merge, deploy or backend changes.
