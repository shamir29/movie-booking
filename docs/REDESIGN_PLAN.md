# Lumora — Redesign & Hardening Plan (Tracks 1–7)

## Audit Findings Summary
1. **Forms & Validation**: Existing forms used raw `useState` without `react-hook-form` + `@hookform/resolvers/zod`, lacked inline field-level error messages, `autoComplete`/`inputMode` attributes, and double-submit guards.
2. **Missing Controls**: Super Admin lacked manual Movie creation (`POST /admin/movies`), full Coupon fields (`PERCENTAGE`/`FLAT`, `maxDiscount`, `minOrderAmount`, `usageLimit`, dates), and User role selector; Theatre Admin lacked `state` and `language` inputs, seat disable/aisle editing, and Edit Show Pricing (`PATCH /shows/:id`); Reset Password lacked confirm-password validation; Verify Email lacked manual token entry & resend.
3. **Search & State Persistence**: Home search fired un-debounced requests without keyboard navigation or URL param persistence; seat selection was lost on refresh; date chips used UTC `toISOString().slice(0, 10)` instead of local date.

## Track Execution Order
- **Track 1**: Upgrade every form to React Hook Form + Zod, fix all missing fields/API mismatches, add debounced keyboard search, URL/session persistence, add `/auth/resend-verification`, log bugs in `/docs/BUGS.md`, and pass Playwright form/field tests.
- **Track 2**: Implement **"THE PRIVATE SCREENING"** art direction (`#07060C` obsidian, `#E8C27A→#F6E2B3` champagne gold, `#7C5CFF→#D946EF` electric violet/magenta, `@fontsource/playfair-display` + `@fontsource/sora` + `@fontsource/inter`), animated SVG logo, OG/favicon/emails/PDF, and WCAG contrast verification script.
- **Track 3**: Build single-canvas `ogl` WebGL aurora + film-grain + dust-cone shader background (with tab-pause, mobile fallback, `prefers-reduced-motion`), Home 3-layer parallax poster wall + projector beam, Movie Details poster ambilight color extraction + Ken Burns, Seat page perspective theatre glow.
- **Track 4**: Integrate `lenis` + `gsap` ScrollTrigger, session curtain preloader, kinetic marquee, text scramble/shimmer/split reveals, 3D tilt poster cards, magnetic spotlight cursor/buttons, seat lock ripple, rolling price digits, SVG countdown ring, confetti + tear-off holographic QR ticket reveal.
- **Track 5**: Redesign all 11+ pages with glassmorphism gradient borders, floating-label inputs, custom city/date pickers, split-screen auth, ticket-stub My Bookings, Recharts Admin dashboards, mobile bottom nav & bottom sheets.
- **Track 6**: Polish AI Booking Concierge, mood search, Best Available seats, recommendations, and review summaries with animated AI badges.
- **Track 7**: Run unit tests, Playwright field tests, concurrency E2E, `axe-core`, Lighthouse mobile audit, contrast script, and update `README.md`.
