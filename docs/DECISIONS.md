# Architecture & Design Decisions

## 1. Package Manager & Monorepo Tooling
- **Decision**: Use **npm workspaces** (`npm@11.13.0` with Node `v24.16.0`).
- **Rationale**: `pnpm` is not installed in the host environment; npm workspaces work natively with zero extra global tooling and cleanly link `/packages/shared` into `/apps/api` and `/apps/web`.

## 2. Monetary Representation (Paise / Integer Minor Units)
- **Decision**: Store all prices, fees, discounts, and payment amounts as **integers in paise** (1 INR = 100 paise) in PostgreSQL and API payloads.
- **Rationale**: Razorpay requires integer amounts in the smallest currency unit (paise). Integer arithmetic eliminates floating-point rounding discrepancies across discounts, convenience fees, GST, and refunds.

## 3. Double-Booking Prevention Strategy
- **Decision**: Two-layer concurrency guard:
  1. **Redis distributed lock (`SET show:{showId}:seat:{seatId} {bookingOrUserId} NX EX 300`)**: Prevents concurrent checkout contention and enables instant real-time UI updates via WebSockets.
  2. **PostgreSQL `BookingSeat` with `UNIQUE(showId, seatId)`**: Written inside the single confirmation DB transaction (`PENDING` -> `CONFIRMED`). `PENDING` bookings store `seatIds` and a `seatSnapshot` JSON array; `BookingSeat` rows are only inserted upon `CONFIRMED` and deleted upon `CANCELLED` (while keeping `seatSnapshot` on `Booking` for audit/history).
- **Rationale**: Guarantees zero double-bookings even under Redis failover or race conditions, while allowing cancelled seats to become immediately bookable again without losing historical booking details.

## 4. Payment Provider Abstraction
- **Decision**: Define a `PaymentProvider` interface (`createOrder`, `verifyPayment`, `verifyWebhookSignature`, `refundPayment`) with two implementations:
  - `RazorpayPaymentProvider` (used when `PAYMENT_PROVIDER=razorpay` and keys are present)
  - `MockPaymentProvider` (default in local dev when Razorpay keys are absent or `PAYMENT_PROVIDER=mock`)
- **Rationale**: Enables full end-to-end local testing without external Razorpay credentials while keeping production webhook signature verification and idempotency paths identical.

## 5. Authentication & Cookie Strategy
- **Decision**: Dual JWT (15m access token, 7d refresh token) stored in `HttpOnly`, `SameSite=Lax` cookies, hashed refresh token stored on `User`, passwords hashed with `argon2id`.
- **Rationale**: Protects tokens from XSS while keeping SSR/API cookie forwarding seamless in Next.js App Router.

## 6. Email & Media Integrations with Safe Fallbacks
- **Decision**:
  - **Movies**: Support TMDB API (`TMDB_API_KEY`) for live import and seed enrichment, with a rich curated 10-movie static fallback so seeding works offline or without an API key.
  - **Email**: Support Resend (`RESEND_API_KEY`) or SMTP via Nodemailer (`SMTP_HOST`), falling back to a structured Pino console/JSON logger transport in local dev so verification, password reset, and e-ticket flows are testable without external SMTP credentials.
  - **Media**: Support Cloudinary (`CLOUDINARY_URL`) with local/URL pass-through fallback.

## 7. Cancellation & Refund Policy
- **Decision**: Bookings can be cancelled by the owner up to **2 hours before `show.startTime`** for a full ticket-amount refund (convenience fee non-refundable, configurable). Cancellations within 2 hours of showtime are rejected with `400 Bad Request`.


## 8. Brand Selection — Lumora (Track 2)
- **Decision**: Rebrand to **Lumora** (*"Cinema, illuminated."*) across workspace packages (`@lumora/*`), SVG wordmark/favicon/OG image/manifest, emails, PDF tickets (`LUM-XXXXXX`), and Swagger docs.
- **Rationale**: Short, memorable, 6-letter phonetic name that pairs naturally with cinema lighting and AI discovery.

## 9. Semantic Embeddings Without Custom pgvector Binaries (Track 5)
- **Decision**: Store 64-dimensional normalized text embeddings as `Float[]` on `Movie` in PostgreSQL and compute cosine similarity + Levenshtein typo-tolerance in `AiService`.
- **Rationale**: Standard `postgres:16-alpine` images work out of the box without requiring custom `pgvector` C-extension compilation or custom container registries, while delivering instant sub-millisecond semantic & mood search across the movie catalog.

## 10. AIProvider Abstraction & Safety Guardrails (Track 5)
- **Decision**: All AI requests execute exclusively on the NestJS backend behind `IAIProvider` (`ClaudeAIProvider` primary when `ANTHROPIC_API_KEY` is set, `FallbackAIProvider` deterministic engine when absent), with 10s timeouts, Redis caching, `@Throttle` rate limits, prompt-injection pattern sanitization, Zod output validation, and zero direct DB write access from model outputs.

## 11. "The Private Screening" Art Direction, Self-Hosted Typography & OGL WebGL (Tracks 2–4)
- **Decision**: Adopt the obsidian (`#07060C`) + champagne gold (`#E8C27A`→`#F6E2B3`) + electric violet/magenta (`#7C5CFF`→`#D946EF`) token palette, self-host `Playfair Display`, `Sora`, and `Inter` via `@fontsource/*`, and use `ogl` (~8KB WebGL) for the single-canvas aurora/projector/dust shader.
- **Rationale**: Self-hosted `@fontsource` fonts guarantee zero external font build failures and optimal FCP/LCP. Using `ogl` instead of full Three.js saves >550KB JS bundle weight while keeping adaptive mobile/reduced-motion fallbacks smooth at 60fps.

## 12. Performance, Navigation Reliability, and Mobile Layout Guards
- **Decision**:
  - Replaced `AnimatePresence mode="wait"` (`PageTransition`) with synchronous pathname-keyed rendering (`<div key={pathname}>`) and removed `layoutId` on movie cards to prevent dynamic routes (`/movies/[slug]`, `/shows/[id]/seats`) from stalling invisible during App Router transitions and avoid per-card `getBoundingClientRect` reflows.
  - Added Server Component ISR data prefetching (`revalidate = 30`) on `/` passed into `HomeClient`, lazy-loaded `ogl`, `lenis`/`gsap`, `CurtainPreloader`, and `AiAssistantWidget` on the client (`ssr: false` / desktop-only guards), and placed Bento AI Recommendations below the movie grid with fixed hero/marquee heights (`CLS = 0`).
  - Positioned the floating `AI Concierge` button at `bottom-20 md:bottom-5` so mobile users can tap the fixed bottom navigation without overlap.

## 13. Minimalist Luxury Light Theme ("Alabaster Premiere") -> Cloud Ice & Royal Cobalt UI System
- **Decision**: Redesigned the default Light Mode around the 9-screen visual direction using Cloud Ice (`#F4F7FB`), Pure White (`#FFFFFF`), Soft Sky (`#EFF4FB`), Cool Slate borders (`#E2E8F0`), Navy Slate ink (`#0F172A`), Secondary Slate (`#475569`), and Royal Cobalt Blue CTAs (`#2563EB` → `#1D4ED8` with `#FFFFFF` text), paired with clean `Sora` + `Inter` typography, the Cobalt Play SVG mark, and clean light/dark theme switching via the Navbar toggle.
- **UI Layouts & Dataset**:
  - Updated Home showcase hero + horizontal 6-card `Now Showing` strip + `All Movies` filter grid, Movie Details wide trailer + circular Cast showcase, Seat Selection 2-column sidebar + curved SVG `Screen` auditorium, Checkout Booking Summary + `Your Details` + `Payment Method` selector, `Booking Confirmed!` QR pass card, and `My Bookings` account sidebar.
  - Expanded seed data in `apps/api/prisma/seed.ts` to 21 TMDB-verified movies across 6 cities, 12 theatres, 24 screens, 456 upcoming shows, 7-day analytics bookings, and the `/movies/meta/live-pulse` endpoint.
- **Verification**: Enforced 28 WCAG 2.1 AA/AAA pairs across both Cobalt Light and Obsidian Dark themes via `scripts/check-contrast.mjs`, verified full E2E flows and zero `axe-core` violations on `/`, `/showtimes`, and `/login`.

## 14. Phase 1 Hardening: Lua Multi-Locks, WebhookEvent Ledger, & Redis Socket Adapter
- **Decision**: Added `Booking.lockToken` (`${userId}:${lockToken}` Redis value), atomic single-round-trip Lua scripts for multi-seat lock acquisition, compare-and-delete release, and TTL extension (`fail-closed 503` on Redis outage), a dedicated `WebhookEvent` table for multi-event idempotency and out-of-order handling, a repeatable 60s BullMQ reconciliation sweep (`reconcileCapturedPayments`), and `@socket.io/redis-adapter` (installed cleanly for multi-instance Socket.IO scaling) with JWT handshake authentication and event rate limiting.
- **Rationale**: Prevents cross-request lock deletion by the same user, eliminates partial-lock races across multi-seat selections, guarantees payment captures either confirm atomically or auto-refund cleanly even across lock expiry, and enables horizontal API scaling across Socket.IO instances.

## 15. Phase 2 Error Envelope, Circuit-Breaker Resilience & Frontend Boundaries
- **Decision**: Standardized API errors via `RequestIdMiddleware` + `AllExceptionsFilter` returning `{ statusCode, code, message, details?, requestId, timestamp }`, auto-applied `.strict()` in `ZodValidationPipe` for `ZodObject` schemas, introduced exponential backoff (`withRetryAndTimeout`) + `SimpleCircuitBreaker` for external providers (keeping booking flows immune to AI/Email outages), split `/health/live` vs `/health/ready`, enabled NestJS shutdown hooks on `SIGTERM`, and added Next.js `error.tsx`/`global-error.tsx`/`not-found.tsx`, `QueryClient` `4xx`-no-retry + single toast handler, offline banner, and WS reconnecting UX.
