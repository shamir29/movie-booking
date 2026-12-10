# Lumora — *Cinema, Illuminated*

> *"Cinema, illuminated."*

A production-grade, full-stack movie ticket booking platform built as a TypeScript npm-workspaces monorepo (`apps/web`, `apps/api`, `packages/shared`) with live seat locking, WebSocket synchronization, BullMQ background expiry, QR/PDF e-tickets, and AI discovery & admin intelligence.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Monorepo & Shared** | npm workspaces (Node >= 20), TypeScript `5.6`, `@lumora/shared` (enums, types, Zod `3.23` schemas) |
| **Frontend (`apps/web`)** | Next.js `14.2` (App Router), React `18`, Tailwind CSS `3.4` (`tailwindcss-animate`, `class-variance-authority`, `tailwind-merge`), Zustand `5`, TanStack React Query `5`, React Hook Form `7` + `@hookform/resolvers`, `lucide-react`, self-hosted `@fontsource/inter` / `@fontsource/sora` / `@fontsource/playfair-display` |
| **Motion, Charts & Realtime** | Framer Motion `11`, GSAP `3`, Lenis `1`, `ogl` (WebGL aurora/projector canvas), Recharts `3`, Socket.IO Client `4.8`, `canvas-confetti`, `sonner` |
| **Backend (`apps/api`)** | NestJS `10.4` (`@nestjs/platform-express`, `@nestjs/swagger`, `@nestjs/throttler`), Zod, `class-validator`, `nestjs-pino` / `pino-http`, `helmet`, `cookie-parser` |
| **Database, Cache & Queues** | PostgreSQL (`postgres:16-alpine`) + Prisma ORM `5.22`, Redis (`redis:7-alpine`) + `ioredis` (`SET NX EX` seat locks & cache), BullMQ `5` (`@nestjs/bullmq` delayed booking expiry & sweeps) |
| **WebSockets & Auth** | Socket.IO `4.8` (`show:{showId}` live seat rooms), JWT access (`15m`) + refresh (`7d`) in HTTP-only cookies (`passport-jwt`), Google OAuth (`passport-google-oauth20`), `argon2` hashing |
| **Payments & Integrations** | Razorpay (`razorpay`) + local Mock Payment Provider, `qrcode` + `pdfkit` PDF e-tickets, Resend / Nodemailer (console fallback in dev), Cloudinary, TMDB API + seeded fallback, AIProvider (Claude API + deterministic fallback) |
| **Testing & A11y** | Jest `29`, Supertest `7`, Playwright Core `1.65`, `axe-core` `4.14`, [scripts/check-contrast.mjs](scripts/check-contrast.mjs) |

---

## Brand & Dual-Theme Design System

- **Light Default — Cloud Ice & Royal Cobalt**: Cloud Ice canvas (`#F4F7FB`), Pure White cards (`#FFFFFF`), Soft Sky elevated controls (`#EFF4FB`), Clean Slate borders (`#E2E8F0`), Navy Slate ink (`#0F172A`), and Royal Cobalt Blue CTAs (`#2563EB` → `#1D4ED8` with `#FFFFFF` text).
- **Dark Mode Toggle — *The Private Screening***: Obsidian base (`#07060C`), velvet surface (`#0F0D18`), Champagne Gold CTAs (`#E8C27A` → `#F6E2B3`), and Electric Violet accents (`#7C5CFF`).
- **Accessibility**: Automated WCAG AA/AAA token verification (`npm run check:contrast` across 28 Dark & Light token pairs), color-blind-safe seat states (`Crown`, `Check`, `Lock`, `X`), mobile-first responsive layouts, and `axe-core` compliance across routes.

---

## Architecture

```mermaid
flowchart LR
  Web["Next.js 14 Web (/apps/web)"] -->|REST /api/v1 + HttpOnly Cookies| API["NestJS API (/apps/api)"]
  Web -->|Socket.IO room show:showId| API
  Web -->|SSE /ai/assistant/stream| API
  API -->|Prisma ORM + UNIQUE(showId, seatId)| PG[(PostgreSQL)]
  API -->|SET NX EX 300 Seat Locks + AI Cache| Redis[(Redis)]
  API -->|Delayed Expiry, Sweep & E-Ticket Jobs| BullMQ[BullMQ Workers]
  BullMQ --> Redis
  API -->|Orders, Refunds & Webhooks| Razorpay[Razorpay / Mock Provider]
  API -->|Structured AI Tools & Moderation| AI[AIProvider / Deterministic Fallback]
```

## Key Features
- **Live Seat Selection & Concurrency Guard**: Redis `SET NX EX` 5-minute seat locks, Socket.IO room broadcasts with reconnect snapshot reconciliation, BullMQ stale-booking expiry + periodic sweep, and PostgreSQL `UNIQUE(showId, seatId)` double-booking guard.
- **Strict Form Validation**: Auth, Profile, Promo Code, Showtime, Theatre Admin (`Halls & Seat Builder`, `Pricing Edit`, `QR Scanner`), and Super Admin (`Manual Movie`, `TMDB Import`, `Coupon`, `User Role`, `Refund`) forms validate via `react-hook-form` + `@lumora/shared` Zod schemas.
- **Lumora AI Suite**: Streaming AI Booking Concierge with checkout handoff, semantic/typo-tolerant mood search, personalized recommendations, smart **Best Available** contiguous seat picker, AI review summary + moderation, admin dynamic pricing suggestions, and Super Admin NL analytics & anomaly radar.

---

## Visual Tour

| Desktop Discovery & Showcase | Movie Details |
| :---: | :---: |
| ![Lumora Home Desktop](docs/screenshots/home-desktop.png) | ![Movie Details](docs/screenshots/movie-details.png) |

| Live Hall Seat Map & Smart Pick | Super Admin Command Console |
| :---: | :---: |
| ![Live Hall Seat Map](docs/screenshots/seat-map.png) | ![Executive Command Console](docs/screenshots/super-admin.png) |

---

## How to Run Locally

### Option A: Full Stack via Docker Compose
1. Ensure Docker Desktop is running, then create `.env` from [.env.example](.env.example):
   ```powershell
   Copy-Item .env.example .env
   ```
2. Build and start PostgreSQL, Redis, API, and Web containers:
   ```powershell
   docker compose up --build -d
   ```
3. Seed sample movies, theatres, screens, shows, coupons, and demo accounts:
   ```powershell
   docker compose exec api npm --workspace=@lumora/api run prisma:seed
   ```

### Option B: Local Node Development (Recommended for Development)
1. Start only PostgreSQL and Redis in Docker:
   ```powershell
   docker compose up -d postgres redis
   ```
2. Copy `.env.example` to `.env` (adjust `POSTGRES_HOST_PORT` and `DATABASE_URL` port if `5432` is already in use locally).
3. Install packages, generate Prisma client, run migrations, and seed the database:
   ```powershell
   npm install
   npm run prisma:generate
   npm run prisma:migrate
   npm run prisma:seed
   ```
4. Build shared schemas and start API & Web servers in two terminals:
   ```powershell
   npm run build:shared
   npm run dev:api
   ```
   ```powershell
   npm run dev:web
   ```

### Service URLs
- **Web App**: http://localhost:3000
- **API Base**: http://localhost:4000/api/v1
- **Swagger / OpenAPI Docs**: http://localhost:4000/api/docs

---

## Environment Variables (`.env.example`)
- **Database & Cache**: `DATABASE_URL`, `REDIS_URL`, optional `POSTGRES_HOST_PORT`
- **API & Auth**: `PORT` (`4000`), `WEB_URL` (`http://localhost:3000`), `CORS_ORIGINS`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, optional Google OAuth (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`)
- **Payments**: `PAYMENT_PROVIDER` (`mock` or `razorpay`), `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- **Optional Integrations** *(safe local fallbacks active when empty)*: `TMDB_API_KEY`, `CLOUDINARY_URL`, `RESEND_API_KEY` / SMTP settings (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`), `ANTHROPIC_API_KEY`
- **Public Web Env**: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_WS_URL`, `NEXT_PUBLIC_PAYMENT_PROVIDER`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`

---

## Demo Credentials (Password: `Password@123`)

| Role | Email | Capabilities |
| :--- | :--- | :--- |
| **User** | `user@lumora.demo` | Discovery, AI concierge, live seat selection, checkout, QR/PDF e-tickets, >2h cancellation, verified reviews |
| **Theatre Admin** | `theatre@lumora.demo` | Theatre & screen seat-layout builder, show scheduling & pricing edit, occupancy/revenue, QR ticket scanner |
| **Super Admin** | `admin@lumora.demo` | Recharts revenue/top-movie analytics, AI NL insights & anomaly radar, manual + TMDB movies, theatre approvals, user moderation, coupons, refunds |

---

## Verification & Quality Scripts

```powershell
npm run check:contrast   # WCAG AA/AAA dual-theme contrast audit (28 pairs)
npm run lint             # API + Next.js ESLint
npm run typecheck        # Strict TypeScript across shared, api, web
npm run build            # Build @lumora/shared, @lumora/api, and @lumora/web
npm run test:api         # API Jest unit & integration tests
npm run test:e2e         # Concurrent seat-locking E2E test (Postgres + Redis)
```

- Architectural & Design Decisions: [`docs/DECISIONS.md`](docs/DECISIONS.md)
- Bug & Interaction Audit Log: [`docs/BUGS.md`](docs/BUGS.md)
- Changelog: [`docs/CHANGELOG.md`](docs/CHANGELOG.md)
