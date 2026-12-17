# Project Context — Multi-tenant Supermarket Ordering System

> Summary of the mentoring and planning conversation that led to this project (Dec 2026).
> Read this together with `CLAUDE.md`. If anything here conflicts with `CLAUDE.md`, `CLAUDE.md` wins.

---

## 1. Why this project exists

- A real problem: small neighborhood supermarkets in rural Egypt take most orders by WhatsApp and phone, and lose track of them at peak time (after Maghrib).
- Built as a portfolio project with one real pilot shop owner, to solve that problem end to end (API, dashboard, storefront).

---

## 2. The problem (from real user research)

He talked to supermarket owners in his rural town (100+ small neighborhood supermarkets, one large one).

Facts collected:
- Orders arrive via **WhatsApp messages and Messenger calls**.
- The shop prepares the order; the customer picks it up, or some shops deliver.
- One owner reported **~15 orders/day**, busiest **after Maghrib until late night**.
- The **owner himself** handles orders on **his own ordinary Android phone**.
- Shops have **many products in many categories** (exact count still unknown — to ask).
- Some shops use a cashier/POS system, others do not.
- The biggest pain: **chaos and lack of organization** (orders scattered, lost, mixed up).

Key insight:
- The pain is **"my orders are chaos"**, not "I don't have a website".
- Customers are used to WhatsApp and calls and won't change habits quickly.
  So the system must be useful **from day one even if no customer uses the storefront**:
  the owner can enter a WhatsApp/phone order manually in **< 20 seconds**.
- All orders (storefront + manual) land in **one dashboard** → one place instead of many.
- A **QR code in the shop** opens the storefront: the customer orders from home and picks up a ready order in seconds.

---

## 3. MVP scope

In the MVP:
1. Products and categories management (owner).
2. Orders dashboard (mobile-first): new → preparing → ready → out_for_delivery → delivered / cancelled.
3. Manual order entry for WhatsApp/phone orders (fast, returning customers auto-filled by phone).
4. Storefront for customers (`/s/[slug]`, opened via link or QR): categories, products, cart, order; pickup or delivery.
5. Delivery fee + **free delivery above a minimum amount** (per-store setting).
6. End-of-day report (orders count, money collected).
7. New-order alerts: Web Push (PWA) + polling while the dashboard is open.

Explicitly **not** in the MVP (the "later" list):
- POS/cashier integration.
- Counted inventory (MVP uses an `is_available` toggle only).
- Online payment (cash only for now).
- Offers, coupons, loyalty points, "buy 2 get 1".
- Shared product catalog by barcode across stores (strong future differentiator).
- Marketplace (all stores in one app).

Strategy: **build for one real pilot store first** (a medium shop whose owner he knows), but design multi-tenant from day one.
The goal is not to sell to 100 stores; it is **one store that actually uses it daily**.

---

## 4. Data model

Entities: **Store** (the tenant), **User**, **StoreMember**, **Customer**, **Category**, **Product**, **Order**, **OrderItem**.

```
Store ──< StoreMember >── User   (many-to-many: a user can work in several stores)
  ├──< Category ──< Product
  ├──< Customer ──< Order
  └──< Order ──< OrderItem >── Product
User ──< Order (created_by_user_id, optional — manual orders)
```

Columns (current version):
- **Store**: id, name, slug (for link/QR, unique), phone, address, logo_url, delivery_fee (Int, piasters), free_delivery_min (Int, piasters), last_order_number (Int), is_active, created_at
- **User**: id, name, phone (unique across the system), password_hash, is_super_admin (default false), created_at — the person who logs in
- **StoreMember**: id, user_id, store_id, role (OWNER / STAFF, no default), created_at — `unique(user_id, store_id)`; FKs `ON DELETE RESTRICT`
  - Changed from the first plan (User with a nullable `store_id` + role): that allowed "owner without a store" and needed one password per store. With StoreMember those states cannot be written ("make illegal states unrepresentable").
  - Login: phone + password → if the user belongs to several stores, a store picker → the chosen `store_id` goes into the JWT; the guard checks the membership still exists.
- **Category**: id, store_id, name, sort_order
- **Product**: id, store_id, category_id (optional; composite FK `(category_id, store_id)` → Category, so the category must be in the same store), name, description, price (Int, piasters; for GRAM products it is the price per kilo, and `line_total = floor(price × grams / 1000)`), unit (free text, for display), unit_type (`PIECE` / `GRAM` / `MILLILITER`), image_url, is_available, deleted_at, created_at. **No barcode in the MVP** (DECISIONS 023).
- **Customer**: id, store_id, name, phone, default_address, created_at — `unique(store_id, phone)`; `unique(id, store_id)` so orders can reference it with a composite FK
- **Order**: id, store_id, customer_id (**required**), created_by_user_id (nullable; null = storefront order; `ON DELETE RESTRICT`), order_number, status (`enum Status`: NEW, PREPARING, READY, OUT_FOR_DELIVERY, DELIVERED, CANCELLED; default NEW), source (`enum Source`: WEBSITE, WHATSAPP, PHONE; no default), fulfillment (`enum Fulfillment`: PICKUP, DELIVERY; no default), delivery_address, subtotal, delivery_fee, total, notes, created_at — `unique(store_id, order_number)`, `unique(id, store_id)`; composite FK `(customer_id, store_id)` → Customer
- **OrderItem**: id, order_id, store_id, product_id, product_name (snapshot), unit_price (snapshot), unit (snapshot), unit_type (snapshot), quantity (Int, in the smallest unit: pieces, grams or millilitres), line_total, created_at — composite FKs `(order_id, store_id)` → Order and `(product_id, store_id)` → Product, so an item can't mix stores; index on `order_id`

An editable diagram exists as `Supermarket Data Model.drawio` (diagrams.net).
Note: the drawio file was made before `barcode`, `last_order_number`, `deleted_at` and Int money were added — he is updating it himself.

---

## 5. Design decisions and the reasoning behind them

| Decision | Why | Trade-off |
|---|---|---|
| `store_id` on every tenant table | Data isolation between shops; one simple rule for every query | Must never be forgotten → enforce in a central layer |
| Customer belongs to one store (not global) | Customers are the shop's business asset; each shop names/notes customers its own way; white-label, not a marketplace | Duplicate rows for the same person across stores; no cross-store features. Migratable later via a global person table keyed by phone |
| Customer ≠ User | Customers have no login (WhatsApp/QR customers would leave if forced to register); identified by phone | — |
| Money as Int (piasters) | Float is approximate (`0.1 + 0.2 = 0.30000000000000004`); totals drift | Must divide by 100 for display |
| Soft delete for products (`deleted_at`) | Old orders keep a valid product reference; reports stay correct | Queries must exclude deleted rows |
| Re-adding a deleted product with the same name | Ask the owner in the UI: "restore the old product?" (system can't know if it's the same product). Long term: barcode as identity | — |
| OrderItem snapshots name + price | Price changes must not rewrite history | Slight duplication |
| `delivery_address` on Order, not Customer | A customer may order to different addresses | — |
| `id` + per-store `order_number` | `id` is internal and global (FKs); `order_number` is human-friendly (#15) and starts at 1 per store; exposing `id` would leak platform volume | Needs safe generation |
| Order number generation | Avoid race condition (two orders reading the same max). Use `UPDATE stores SET last_order_number = last_order_number + 1 ... RETURNING` inside the order transaction, plus `unique(store_id, order_number)` as a safety net | — |
| Status changes | State machine (e.g. cancelled can't go to out_for_delivery) + atomic `UPDATE ... WHERE id = ? AND status = ?`; 0 rows affected → "order changed, refresh" (optimistic locking). A separate check-then-update has a race | — |
| Modular monolith + PostgreSQL | Max ~3000 orders/day across 100 stores — tiny load. "Choose boring technology" | — |
| Polling + Web Push, no WebSockets | Only shop dashboards poll: 100 devices / 10s ≈ 10 req/s (trivial). WebSockets add reconnect logic, state and pub/sub on weak rural mobile networks. The real need is alerting a phone in a pocket → Web Push | Up to ~10s delay (fine for groceries) |
| Mobile-first dashboard as PWA | Owner uses an ordinary Android phone while standing in the shop | — |

Principles learned along the way:
- The data model reflects the **business model**; no absolute right answer, only the right answer for the context with a known cost.
- **Compute the numbers** instead of fearing scale.
- When unsure about an effect, **simulate it with a small example on paper**.
- Let the **database enforce invariants** (constraints, FKs, unique) — the last line of defense.
- Some data problems are solved by **asking the user in the UI**.
- Before choosing between two solutions, ask whether it is the **right question** (polling vs WebSockets → the real need was push notifications).

---

## 6. Security rules ("never trust the client")

- `store_id` for dashboard requests comes from the **JWT on the server**, never from the request (otherwise IDOR: changing `store_id=7` to `8` leaks another shop's data).
- Enforce tenant scoping in layers: Nest guard/interceptor puts `storeId` on the request → data layer adds `where store_id` automatically (Prisma client extension or base repository) → optionally Postgres Row Level Security → tests (user of store 7 requesting an order of store 8 gets 404).
- Storefront customers have **no token**; the store is identified by the slug in the URL.
- Order creation request contains only intent: `items: [{ product_id, quantity }]`, fulfillment, phone, address.
  The server ignores any client price/total, loads prices from the DB, computes subtotal, delivery fee and total, and validates:
  product belongs to this store, not deleted, available; quantity is a positive integer with a max limit.
- Global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })` strips unknown fields (e.g. `price`).
- Rate limiting on order creation (`@nestjs/throttler`).
- `.env` is never committed.

---

## 7. Tech stack

- **Database**: PostgreSQL 18 (Docker Compose locally, Neon free plan in production, both 18.x).
- **Backend**: NestJS 12, ESM (`"type": "module"`, relative imports end with `.js`), Vitest, oxlint, TypeScript strict.
- **ORM**: Prisma **7** (not 8, not 6): `prisma.config.ts`, `@prisma/adapter-pg` + `pg` required, client generated into the project, `dotenv` needed. Follow the official Prisma NestJS guide; older tutorials/AI answers using Prisma 6 syntax will not work.
- **Frontend**: Next.js + React Query, one app with `/s/[slug]` (storefront) and `/dashboard` (owner). PWA for the dashboard.
- Not needed now: Redis, WebSockets, microservices, Kubernetes.

Backend setup order (install each package only when its step is reached):
1. Nest project ✅
2. Postgres via Docker Compose ✅
3. `@nestjs/config` ✅
4. Prisma 7 + PrismaService + first model (`Store`) + first migration ✅
5. `class-validator`, `class-transformer`, global `ValidationPipe` ✅
6. Health endpoint + deploy
7. `argon2` (password hashing)
8. `@nestjs/jwt` (auth guard without Passport, per Nest docs)
9. Roles guard (hand-written)
10. Tenant scoping (hand-written)
11. `@nestjs/throttler`
12. `helmet` + CORS
13. `@nestjs/swagger`
Later: tests (Vitest + supertest), `nestjs-pino`, `web-push`, image upload.

---

## 8. Build plan (~8–10 hours/week → ~5–6 weeks to the pilot)

1. **Foundation**: repo with `api/` and `web/`, Docker Postgres, deploy a hello-world, `DECISIONS.md`, `README.md`.
2. **Database + first vertical slice**: schema + migration, seed data (1 store, categories, ~20 products); owner login → add category → add product → list products (includes auth, guard, tenant scoping).
3. **Storefront + ordering**: `/s/[slug]`, cart, order creation with full validation, order number from store counter, all inside a transaction.
4. **Dashboard**: mobile-first orders screen with polling, status changes (state machine + atomic update), manual order entry < 20s.
5. **Pilot readiness**: PWA + Web Push, end-of-day report, store QR code → hand over to the pilot store owner.

Working rules: small commits with clear messages, **public** GitHub repo, every important decision added to `DECISIONS.md` (decision, alternatives, why, trade-off) — written by Abdulrahman himself.

---

## 9. Current status (as of 2026-12-17)

Done:
- NestJS 12 project created (ESM + Vitest), folder renamed to `api/`, `Hello World` runs on `localhost:3000`.
- `@nestjs/observe` and `@nestjs/mau` removed (and the `deploy` script); Observe section removed from `api/AGENTS.md`.
- Git initialized at the repo root (not inside `api/`), root `.gitignore` (`node_modules/`, `dist/`, `.env`).
- Docker Desktop installed (WSL 2). `docker-compose.yml` at the root runs PostgreSQL 18 (`postgres:18-alpine`, volume mounted at `/var/lib/postgresql` as the 18 image requires; upgraded from 17 to match Neon) (`supermarket-db`, user/password/db `supermarket`, host port **5433** → container 5432, volume `pgdata`, healthcheck). Host port is 5433 because a native Windows PostgreSQL 18 service already uses 5432.
- `CLAUDE.md` moved to the repo root; `api/CLAUDE.md` only imports `@AGENTS.md` (Nest 12 notes).
- `api/.env` (ignored) and `api/.env.example` (committed) with `NODE_ENV`, `PORT`, `DATABASE_URL`.
- `@nestjs/config` installed: global `ConfigModule` + `validateEnv` in `src/config/env.validation.ts` (plain function, no library; app refuses to start on missing/invalid vars). `main.ts` reads `PORT` from `ConfigService`.
- `"strict": true` confirmed in `api/tsconfig.json`.
- Public GitHub repo `abdulrhman-mustafa/multi-tenancy-supermarket`, branch `main`. He makes commits and pushes by hand (no AI co-author lines); small Conventional Commits.
- Prisma **7.10.1** set up: `prisma`, `@prisma/client`, `@prisma/adapter-pg`, `pg`, `dotenv`. Config file is `api/prisma.config.ts` (`init` named it `prisma7.config.ts`; he renamed it to the standard name). Client generated into `api/src/generated/prisma` (git-ignored, lint/prettier-ignored; `postinstall` runs `prisma generate`). Scripts: `db:migrate`, `db:studio`, `db:generate`.
- `PrismaService` (extends `PrismaClient` with the `PrismaPg` adapter, URL from `ConfigService`) in a `@Global()` `PrismaModule`. `onModuleInit` runs `SELECT 1`, because with a driver adapter `$connect()` does not open a connection, so bad credentials would only fail on the first request.
- **`Store` model written by him** and reviewed; first migration `create_store`:
  - `id` uuid v7 (`@default(uuid(7)) @db.Uuid`): avoids enumeration; v7 is time-ordered, so index inserts go to the end. Real protection is still authorization (IDOR), not unguessable ids.
  - `slug` required + `@unique`; `phone` String (leading zero, length, `+20`); `logo_url` optional.
  - `delivery_fee Int` required, no default: the admin sets it when registering the store (every store offers both delivery and pickup; fulfillment is chosen per order). Alternatives rejected: `@default(0)` (silent free delivery if forgotten), nullable (null handling everywhere).
  - `free_delivery_min Int?`: `null` = no free delivery; `0` would mean every order is free.
  - `is_active @default(false)`: a new store waits for the super admin to activate it.
  - `last_order_number @default(0)` (first order = #1; he found the off-by-one on paper).
  - `created_at @db.Timestamptz(3)`: stores an instant (UTC); needed for Cairo-day reports. Precision 3 = JS `Date` milliseconds.
  - Naming: snake_case fields and the model name as the table name (`"Store"`), **no `@map`/`@@map`** (his choice; raw SQL must quote `"Store"`).
  - No `updated_at` for now (his choice; can be added later with a small migration).
- `class-validator` + `class-transformer` installed; global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })` in `main.ts`. Checked: an extra `total` field → 400 `property total should not exist`.

- Health: `@nestjs/terminus`, `GET /health` (liveness, no dependencies) and `GET /ready` (Prisma ping, 3 s timeout, 503 when the DB is down). `main.ts`: `enableShutdownHooks()`, listen on `0.0.0.0`. Script `start:deploy` = `prisma migrate deploy && node dist/main`; `.node-version` = 24; `render.yaml` Blueprint at the repo root.
- Local Postgres upgraded to 18 to match Neon (18.7).
- `DECISIONS.md` skeleton created (21 decisions; he fills in Why / Trade-off himself).

Deploy (live):
- Render free web service, Frankfurt: https://multi-tenancy-supermarket.onrender.com (`/health`, `/ready`). Created by hand in the dashboard (`render.yaml` is documentation only). Auto-deploys on every push to `main`; `start:deploy` runs `prisma migrate deploy` first, so pushing a migration applies it to Neon.
- Neon: project `supermarket`, branch `production`, Frankfurt, Postgres 18, free plan. **Direct** connection string (no `-pooler`), stored only in Render's env vars. Password was rotated after it leaked into a chat.

- **`User` + `StoreMember` written by him** (migration `create_user_and_store_member`): enum `Role { OWNER, STAFF }`, `role` has no default (a forgotten role must be a compile error, not a silent OWNER), `is_super_admin @default(false)` (least privilege), `@db.Uuid` on the FKs.
- **`Category` + `Product` written by him** (migration `add_category_and_product`): composite FK `(category_id, store_id)`, `ON DELETE RESTRICT`, `unit` free text, no barcode.
- **Indexes** (migration `add_store_id_indexes`): `@@index([store_id])` on Product and Category. Order needs none: `unique(store_id, order_number)` already starts with `store_id` (leftmost-prefix rule). StoreMember and Customer are covered by their uniques the same way.
- **Seed data** (`api/prisma/seed.ts`, `npm run db:seed`, runs with `tsx`): super admin, two stores (Haj Mahmoud: owner + staff, 3 categories, 7 products; Haj Sayed: 1 category, 1 product) to catch tenant leaks. Idempotent (`upsert`). Refuses to run unless `DATABASE_URL` is localhost. All fake users use the password `password123`, hashed with `argon2`.
- **`Customer` + `Order` + `OrderItem` written by him** (migration `add_customer_order_order_item`), see section 4. Decisions taken while writing them:
  - Tenant isolation in the database: composite FKs Order → Customer, OrderItem → Order and OrderItem → Product, all on `store_id`.
  - Enums for status/source/fulfillment; no defaults except `status = NEW` ("fail fast" instead of guessing).
  - `customer_id` required. Walk-in purchases are out of scope: the system organizes remote orders and is not a POS (so no `IN_PERSON` source).
  - `created_by_user_id ON DELETE RESTRICT`: an employee who leaves loses their `StoreMember` row, not their `User` row, so order history keeps the author.
  - Quantities: `enum Unit { PIECE, GRAM, MILLILITER }` as `unit_type` on Product (snapshot on OrderItem); `quantity` is an `Int` in that unit (1.5 kg = 1500). `unit` stays free text for display. Migration `add_unit_type` (local DB was reset and reseeded; Neon had no products).
- Prisma 7 note: `migrate dev` does **not** run `generate`. Run `npm run db:generate` after every schema change.
- Local API port is 4000 (3000 is used by another Next.js project on his machine).

- **Auth: login, store selection and the global guard are done** (as of 2026-12-14; refresh/logout still to do):
  - Library: `@nestjs/jwt` + `argon2` (his choice over the new `@nestjs/authentication` 0.1: proven, and he wants to understand every line).
  - `RefreshToken` model written by him (migration `add_refresh_token`): `user_id`, `store_id` (nullable: the super admin has no store), `token_hash` (`@unique`; SHA-256 of a long random token, not the token itself), `expires_at`, `revoked_at` (mark, don't delete: keeps history and lets us detect reuse). Both FKs `ON DELETE RESTRICT`. Not used yet.
  - Env: `JWT_SECRET` (≥ 32 chars; `.env.example` has `change-me` on purpose so a copied example fails validation) and `JWT_ACCESS_TTL_SECONDS` (900 = 15 minutes, no default). Both are set in Render too, with a different secret from local.
  - `src/common/phone.ts`: `normalizePhone` (Arabic/Persian digits → English, strips spaces/dashes and `+20`/`0020`/`20`, returns local `01XXXXXXXXX` or `null`); 15 tests written by him (TDD). Used by `LoginDto` via `@Transform`, so the rule lives in one place.
  - `src/common/password.ts`: `hashPassword` / `verifyPassword(hash, plain)` with argon2.
  - `POST /auth/login` (200, `@Public()`): checks phone + password, never creates users. One message and 401 for "unknown phone" and "wrong password" (user enumeration); always runs `argon2.verify`, against a dummy hash when the phone is unknown (timing attack). Then:
    - super admin → 403 (no admin panel yet); 0 stores → 403;
    - 1 store → `{ accessToken }` = `{ sub, type: "access", store_id }` (no `role`, decision 034);
    - 2+ stores → `{ selectionToken, stores }`; selection token = `{ sub, type: "store_selection" }`, 5 minutes (decision 035).
  - `POST /auth/select-store` (200, `@Public()` because the global guard only accepts access tokens): checks the Bearer header, `verifyAsync`, `type === store_selection`, then the `StoreMember` row for (`sub`, `storeId`). Not a member or unknown store → the same 403 (no store enumeration). Issues the access token with `store_id` from the membership row.
  - Token types live in `src/auth/token-type.ts` (`TOKEN_TYPE`); the access token is signed only in `AuthService.signAccessToken` (DRY).
  - **Global `AuthGuard`** (`APP_GUARD` in `AuthModule`, secure by default) + `@Public()` (`src/auth/public.decorator.ts`, `SetMetadata`). Open routes: `login`, `select-store`, `/health`, `/ready`. The guard: Bearer header → `verifyAsync` → `type === access` → loads `StoreMember` for (`sub`, `store_id`) on every request (the database decides, decision 034); a removed member gets **401** so the app sends them back to login. Sets `request.user = { userId, storeId, role }`. Wrong token type → 401 (token confusion).
  - e2e test: `GET /` without a token → 401 (negative test for secure by default).
  - Seed now also has Haj Mahmoud's second branch (`haj-mahmoud-station`) and a user with no store (`01000000004`, يوسف) to test every login case.
  - Live on Render: `/ready` 200, protected routes 401 without a token.

- **Roles guard** (Mon 2026-12-14): `@Roles()` decorator + global `RolesGuard` (after `AuthGuard`), **deny by default**: a protected route without `@Roles()` → 403. Reads `request.user.role` (from the database, decision 034). Decision 036: what STAFF can do vs OWNER only.
- **Refresh tokens** (Mon 2026-12-14): login and select-store return `{ accessToken, refreshToken }`. Refresh token = `randomBytes(32)` base64url; only its SHA-256 is stored (`src/common/hash-generate-token.ts`); lifetime `JWT_REFRESH_TTL_DAYS` (env, validated). `POST /auth/refresh` (`@Public()`): not found → 401; already revoked → revoke all the user's tokens (reuse detection) → 401; expired → 401; no longer a member → 401; then rotation with an atomic `updateMany ... where revoked_at: null` (count 0 → reuse) and new tokens.
  For now the refresh token travels in the JSON body; moving it to an `httpOnly` cookie is on the "later" list (with the frontend and the domain decision).
- **Logout** (Thu 2026-12-17): `POST /auth/logout` (`@Public()`, 204, no body): hashes the sent refresh token and sets `revoked_at` with one `updateMany ... where revoked_at: null` (idempotent; same answer for unknown/already revoked tokens, so nothing leaks). A refresh with a logged-out token is treated as reuse.
- Guards and decorators moved into `src/auth/guards/` and `src/auth/decorators/`.
- **Rate limiting** (Thu 2026-12-17): `@nestjs/throttler` v6, **on `POST /auth/login` only** (his choice): `@UseGuards(ThrottlerGuard)` + `@Throttle({ default: { limit: 10, ttl: minutes(1) } })`; no global `ThrottlerGuard`, so `/health` and `/ready` are never throttled. `ThrottlerModule.forRoot` default is also 10 per `minutes(1)`. Counted per IP; the 11th attempt in a minute → 429. v6 `ttl` is in **milliseconds** (use `minutes()`/`seconds()`).
  `main.ts`: `app.set('trust proxy', 1)` (with `NestExpressApplication`), so behind Render's proxy the real client IP is used. `1` = trust only Render's proxy hop; `true` would let a client fake `X-Forwarded-For` and bypass the limit. Verified on Render: attempts 11–12 → 429, `/ready` → 200.
- **Auth is done** (login, store selection, guards, roles, refresh with rotation, logout, rate limiting).

---

## 10. Next micro-steps (in order, one at a time)

1. **Categories** for the logged-in store, one endpoint per micro-step: first `GET /categories` (OWNER + STAFF, only the token's store, ordered by `sort_order`), then create, rename, delete rules (create/rename/delete are OWNER only, decision 036).
2. Then products.

## 11. "Later" list (do not build now)

- Refresh token in an `httpOnly` cookie instead of the JSON body (needs frontend + same-site domain: `app.com` + `api.app.com`, or a Next.js proxy). Access token in memory only.
- Store status beyond `is_active` (setup / active / suspended). For now `is_active` only means "storefront visible to customers"; the dashboard works for members.
- Delete expired/revoked refresh tokens (cleanup job).
- `@CurrentUser()` decorator and a type for `request.user` (when the first real controller needs it).
- Move Bearer parsing for the selection token out of `AuthService` (the service should not read HTTP headers).
- Test for `+20 010...` input in `normalizePhone`.
- CHECK constraints (price ≥ 0, quantity > 0, delivery orders need an address).
- Index on `RefreshToken.user_id`.
- Custom domains / subdomains per store (path `/s/[slug]` is enough; shops won't pay for domains). Keep the QR URL stable forever.
- Move the API off Render free before the pilot (sleeps after 15 min, ~1 min to wake).
- Offers/coupons, barcode + shared catalog, feature flags, admin panel.
- Account lockout / per-phone limit after many failed logins (today the limit is per IP only).
- CI on GitHub Actions: `prettier --check`, `tsc`, tests on every push.

## 12. Open homework

- Ask the pilot owner: how many orders are calls vs WhatsApp; would customers order from a link; approximate number of products; how much would he pay per month (don't say a number first).
- Decision for the phone storage format (local `01…`, Arabic digits accepted) — he writes it.
- Decision for the storefront URL (path `/s/[slug]`, stable QR) — he writes it.
- Update the drawio diagram (`docs/Super_markets.drawio`).
