# Track 1–6 Audit & Improvement Plan

## Audit Summary
- **Lint**: `npm run lint` fails in `@lumora/web` because `.eslintrc.json` is missing (`next lint` prompts interactively).
- **Typecheck & Unit/E2E Tests**: `typecheck`, `test:api` (3 suites / 6 tests), and `test:e2e` pass, but multiple concurrency, WebSocket, countdown, validation, hydration, and N+1 defects were identified during the audit.
- **Seed Data**: 2 of 10 seeded TMDB poster URLs (`Kalki 2898 AD` and `Maharaja`) return HTTP 404.

## Execution Roadmap
1. **Track 1 (Bug Audit & Fixes)**: Document all bugs in `/docs/BUGS.md`, fix ESLint config, broken posters, auth refresh race condition, protected route flicker, SeatSocket disconnect/reconnect snapshot & hold tracking, duplicate PENDING booking lock overwriting, periodic stale booking expiry sweep, failed payment re-order `P2002`, countdown server-time drift, Zod validation across every controller, N+1 queries (`showtimes`, `updateMovieStatus`), missing composite indexes, and add regression tests for each fix.
2. **Track 2 (Unique Brand)**: Rebrand from Lumora to **Lumora** (`@lumora/*`, SVG wordmark/favicon, OG image, manifest, email & PDF ticket branding, confident short microcopy).
3. **Track 3 (Design Tokens & WCAG Contrast)**: Semantic dark cinematic CSS variables + Tailwind tokens, programmatic WCAG AA/AAA contrast check script (fails CI on violation), color-blind-safe seat states (icons + borders + patterns), redesigned responsive pages & sticky mobile CTAs.
4. **Track 4 (Motion & Performance)**: Motion tokens (`prefers-reduced-motion`), `AnimatePresence` route transitions, poster-to-details `layoutId`, memoized `Seat` spring press, animated totals & success ticket reveal, `next/image` with blur placeholders, lazy-loaded modal/charts, prefetching.
5. **Track 5 (Advanced AI Features)**: `AIProvider` (Claude primary + deterministic fallback), Redis-cached & rate-limited backend endpoints with Zod validation & prompt-injection guards: streaming AI Booking Assistant (tool calling + checkout handoff), semantic/typo-tolerant search (`pgvector` / embeddings), personalized recommendations, smart seat selector ("Best available"), review intelligence + moderation, dynamic pricing suggestions (admin-approved), Admin AI NL analytics + demand forecast + anomaly flags, AI badge + thumbs feedback + latency logging.
6. **Track 6 (Verify & Deliver)**: Full test suite, contrast audit, axe accessibility audit, Lighthouse audit, updated `README.md`, `CHANGELOG.md`, and final report.
