# Exact waaw.design scripts

Pulled from https://waaw.design on 2026-12-17. These are the unmodified originals,
kept here so the QORVA implementation uses waaw's exact motion code rather than a
re-implementation.

| File | Source | What it drives |
| --- | --- | --- |
| `site.js` | `assets/js/site.js?v=cb0260b288` | whole-site behaviour (single IIFE) |
| `goo.js` | `assets/js/goo.js` | liquid hover on `.btn`, `.nav-cta` |
| `glass-motion.js` | `assets/js/glass-motion.js` | hover choreography for `.gi[data-glass]` icons |
| `smooth.js` | `assets/js/smooth.js` | smoothed wheel scrolling |
| `illo.js` | `assets/js/illo.js` | 3D service illustrations (`kit`, `carousel`, `webrow`) |
| `landscape.js` | `assets/js/landscape.js?v=e6ddc324eb` | footer Dubai skyline + camel caravan canvas (parked draft on the live site) |
| `blocks/01-topbar.js` | `site.js` 72-148 | frosted bar, hide-on-scroll, phone sheet |
| `blocks/02-services-menu.js` | `site.js` 149-203 | top-bar services dropdown |
| `blocks/03-reveal.js` | `site.js` 579-601 | `[data-reveal]` on scroll |
| `blocks/04-svc-light.js` | `site.js` 1431-1442 | pointer light on `.svc-card`, `.cta-band` |
| `blocks/05-about-process-dial.js` | `site.js` 921-1003 | pinned process dial on About |

SHA-256 checksums are in `/tmp/opencode/waaw/EXACT-JS/SHA256SUMS.txt`.
