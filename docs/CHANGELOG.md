# Changelog

## [2.0.0] — Track 1–6 Hardening, Rebrand & Lumora AI
### Added
- **Brand Identity (`Lumora`)**: Custom SVG wordmark, favicon, OG image, PWA manifest, dark email template header, and branded PDF e-tickets (`LUM-XXXXXX`).
- **Design System & WCAG**: CSS custom property token system in `globals.css` + `tailwind.config.ts`, programmatic contrast verifier (`npm run check:contrast`), and color-blind-safe seat states (icons, borders, and labels).
- **Motion & Performance**: Motion tokens (`MOTION_DURATION`, `EASE_CINEMATIC`, `SPRING_SNAPPY`), `MotionConfig reducedMotion="user"`, `PageTransition`, shared `layoutId` poster transitions, memoized `SeatButton`, `AnimatedPrice`, `next/image` blur placeholders, lazy-loaded trailer modal, and hover prefetching.
- **Lumora AI Suite (`apps/api/src/ai/`)**:
  - Streaming AI Booking Concierge (`POST /ai/assistant/stream`) with whitelisted read-only tools & checkout handoff
  - Semantic & typo-tolerant movie search (`GET /ai/search`) using text embeddings + Levenshtein distance
  - Personalized recommendations (`GET /ai/recommendations`) with cold-start trending fallback
  - Smart "Best Available" seat selector (`GET /ai/shows/:showId/best-seats`) with center & orphan-seat scoring
  - Review Intelligence summary (`GET /ai/movies/:movieId/review-summary`) + automatic review moderation
  - Dynamic pricing suggestions (`GET /ai/shows/:showId/pricing-suggestion`) with safety caps & Theatre Admin approval
  - Admin NL Analytics (`POST /ai/admin/insights`), show demand forecast, anomaly/hold-abuse radar, AI badges, thumbs feedback, and latency logging.

### Fixed (Track 1 Audit — 13 Bugs)
- Added ESLint configuration in `apps/web/.eslintrc.json` and fixed unused symbol warnings (`BUG-01`).
- Replaced broken seeded TMDB poster URLs with verified HTTP 200 URLs (`BUG-02`).
- Deduplicated concurrent `/auth/refresh` requests with a single-flight mutex (`BUG-03`).
- Added `<AuthGuard>` on all user/admin protected routes to eliminate auth flicker (`BUG-04`).
- Hardened Redis seat lock replacement, periodic stale booking sweep, and theatre approval check (`BUG-05`, `BUG-06`).
- Added Socket.IO reconnect snapshot refetch and `seats:hold`/`checkout:entered` tab-close auto-release (`BUG-07`).
- Fixed checkout countdown drift via `serverNow` offset and duplicate expiry redirect guard (`BUG-08`).
- Reused failed payment records on retry and made booking confirmation atomic inside `$transaction` (`BUG-09`, `BUG-10`).
- Fixed navbar hydration mismatch, Escape/outside-click handling, mobile nav drawer, error/retry UI, and eliminated N+1 `/showtimes` queries (`BUG-11`, `BUG-12`, `BUG-13`).
