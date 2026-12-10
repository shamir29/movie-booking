# Lumora — Implementation Plan

## Architecture Overview
- **Monorepo**: npm workspaces (`/apps/web`, `/apps/api`, `/packages/shared`)
- **Shared Package (`/packages/shared`)**: TypeScript types, Zod validation schemas, enums, currency/seat formatting helpers, and API contract types shared between Next.js and NestJS.
- **Backend (`/apps/api`)**: NestJS 10 modular monolith with `/api/v1` global prefix, Swagger/OpenAPI at `/api/docs`, Pino structured logging, Helmet, CORS, Throttler rate limiting, Prisma ORM (PostgreSQL), ioredis (seat locking + caching), BullMQ (stale booking expiry + email/e-ticket dispatch), Socket.IO gateway (`/shows` namespace, `show:{showId}` rooms).
- **Frontend (`/apps/web`)**: Next.js 14 App Router, Tailwind CSS, shadcn/ui-inspired dark cinematic components, Zustand (auth + city + booking countdown store), TanStack Query, Socket.IO client, Framer Motion.

## Phased Execution Plan
1. **Phase 1: Foundation, Monorepo, Docker, Prisma Schema & Seed**
   - Root workspace config, `docker-compose.yml`, `.env.example`, `/docs/DECISIONS.md`.
   - `/packages/shared` with Zod schemas, enums, and shared domain types.
   - `/apps/api` NestJS scaffold + Prisma schema (all 14 entities + indexes + `UNIQUE(showId, seatId)`), initial migration, and deterministic/TMDB-capable seed script.
   - `/apps/web` Next.js 14 scaffold with dark cinematic Tailwind theme.
2. **Phase 2: Auth + RBAC, Discovery APIs & Discovery UI**
   - Argon2 password hashing, JWT access + refresh tokens in HTTP-only cookies, Google OAuth strategy, email verification & forgot/reset password flows, RBAC guards (`USER`, `THEATRE_ADMIN`, `SUPER_ADMIN`).
   - API modules: `movies`, `theatres`, `screens`, `shows`, `users`.
   - Frontend: Home (Now Showing / Upcoming, filters, search, city selector), Movie Details (cast, trailer embed, reviews, wishlist), Showtimes by city & date, Auth pages, Profile.
3. **Phase 3: Interactive Seat Map, Redis Seat Locks, WebSockets & Mock Checkout**
   - Redis `SET show:{showId}:seat:{seatId} <userId> EX 300 NX` atomic seat locking with Lua release verification.
   - `bookings/lock` endpoint creating `PENDING` booking with idempotency key, countdown expiry, and BullMQ delayed expiration job.
   - Socket.IO gateway broadcasting real-time `seat:locked`, `seat:released`, `seat:booked` events to `show:{showId}` room + auto-release on disconnect/expiry.
   - `PaymentProvider` interface + `MockPaymentProvider` for local dev.
   - Frontend: Interactive category-colored seat map, live seat status updates, 5-minute countdown timer, Checkout & Booking Success pages.
4. **Phase 4: Razorpay, Webhooks, E-Tickets (QR/PDF), Emails & Cancellations**
   - `RazorpayPaymentProvider` (test mode) with HMAC-SHA256 webhook signature verification and idempotent webhook handling.
   - E-ticket generator (`qrcode` + `PDFKit`), confirmation emails (`Resend` / `Nodemailer` with local/Ethereal fallback) dispatched via BullMQ worker.
   - Booking history (upcoming/past) & cancellation with >2h refund policy + Razorpay/mock refund.
5. **Phase 5: Theatre Admin, Super Admin, Coupons, Analytics, Reviews & Wishlist**
   - Theatre Admin: Theatre/Screen CRUD, visual seat layout builder, Show scheduling & category pricing, show occupancy/revenue, QR ticket scanner/validation.
   - Super Admin: Movie CRUD + TMDB import, theatre/admin approval, user moderation, coupon management, revenue/bookings/top-movies analytics dashboard, refunds/disputes.
   - User: Verified-booker-only reviews, wishlist / notify-me notifications.
6. **Phase 6: Testing, Hardening & Documentation**
   - Unit tests for booking, Redis lock, and payment/webhook services.
   - E2E concurrency test proving two concurrent users cannot book the same seat.
   - Security & validation audit, `README.md` with architecture diagram, env vars, Docker setup, and demo credentials.
