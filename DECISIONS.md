# Decisions

Important technical and product decisions, why they were made, and what they cost.
Format for each: **Decision · Alternatives · Why · Trade-off**.

> Written by Abdulrahman. `<!-- ... -->` comments are prompts to think about; delete them once the section is written.

---

## 001 — Store money as integer piasters

- **Decision:** Every money column is an `Int` holding piasters (12.50 EGP → `1250`).
- **Alternatives:** `Float` / `Double`; `Decimal(10,2)`.
- **Why:** Float is approximate (`0.1 + 0.2 = 0.30000000000000004`), so totals drift.
  `Decimal` is exact too, but Prisma returns it as a `Decimal` object: `+` doesn't work (`a.plus(b)`), and it arrives in JSON as a string.
  An `Int` is exact, fast, and a plain `number` in TypeScript.
- **Trade-off:** Every display must divide by 100, and every input must multiply by 100. Forgetting it once shows a price 100× too big or too small.

---

## 002 — PostgreSQL, not MongoDB

- **Decision:** PostgreSQL.
- **Alternatives:** MongoDB.
- **Why:** <!-- What about this data is relational? Think: orders → items → products, money, constraints (unique, FK), transactions for order number. -->
- **Trade-off:** <!-- What does a fixed schema cost you? -->

## 003 — Modular monolith

- **Decision:** One NestJS app, split into modules.
- **Alternatives:** Microservices.
- **Why:** <!-- Do the numbers: ~3000 orders/day across 100 stores. -->
- **Trade-off:** <!-- -->

## 004 — Prisma 7 (not 6, not 8)

- **Decision:** Prisma ORM 7 with the `@prisma/adapter-pg` driver adapter.
- **Alternatives:** Prisma 6 (Rust query engine); Prisma 8 (newest, the default for new apps since late 2026); TypeORM / Drizzle.
- **Why:** <!-- Why not 6? (engine binary, binaryTargets) Why not 8 yet? -->
- **Trade-off:** <!-- -->

## 005 — `store_id` on every tenant table, taken from the token

- **Decision:** Every tenant table has `store_id`; on dashboard requests it comes from the JWT on the server, never from the body/query.
- **Alternatives:** Send `store_id` from the client; a database (schema) per store.
- **Why:** <!-- What is IDOR? What happens if store 7 changes the id to 8? -->
- **Trade-off:** <!-- Must never be forgotten in a query → where will you enforce it centrally? -->

## 006 — Store `id` is UUID v7

- **Decision:** `@default(uuid(7)) @db.Uuid`.
- **Alternatives:** `Int @default(autoincrement())`; UUID v4.
- **Why:** <!-- Enumeration. Why is this NOT the real protection? Why v7 and not v4 for the index? -->
- **Trade-off:** <!-- Size, readability while debugging. -->

## 007 — New stores start inactive

- **Decision:** `is_active @default(false)`; the super admin activates a store.
- **Alternatives:** Active immediately on sign-up.
- **Why:** <!-- -->
- **Trade-off:** <!-- -->

## 008 — `delivery_fee` is required, with no default

- **Decision:** `delivery_fee Int` (not nullable, no default). Every store offers both delivery and pickup; the customer chooses per order.
- **Alternatives:** `@default(0)`; nullable (`null` = not set yet).
- **Why:** <!-- When does the admin know the fee? What would a forgotten default(0) do? -->
- **Trade-off:** <!-- -->

## 009 — `free_delivery_min` is nullable

- **Decision:** `free_delivery_min Int?` — `null` means no free delivery.
- **Alternatives:** Required `Int`, using `0` for "no free delivery".
- **Why:** <!-- Simulate on paper: order of 50 EGP, free_delivery_min = 0. -->
- **Trade-off:** <!-- Every total calculation must handle null first. -->

## 010 — Per-store order number from a counter on Store

- **Decision:** `Store.last_order_number @default(0)`, incremented with an atomic `UPDATE ... RETURNING` inside the order transaction, plus `unique(store_id, order_number)`.
- **Alternatives:** `SELECT max(order_number) + 1`; show the global `id`.
- **Why:** <!-- Race condition: two orders at the same moment. Why default 0 and not 1? -->
- **Trade-off:** <!-- -->

## 011 — Timestamps are `timestamptz(3)`

- **Decision:** `created_at DateTime @default(now()) @db.Timestamptz(3)`.
- **Alternatives:** `timestamp(3)` (Prisma's default, no time zone); precision 6.
- **Why:** <!-- End-of-day report in Cairo time. Why 3 and not 6 (JS Date)? -->
- **Trade-off:** <!-- -->

## 012 — snake_case names, no `@map`

- **Decision:** Prisma fields in snake_case and the model name as the table name (`"Store"`), without `@map` / `@@map`.
- **Alternatives:** camelCase in code + `@map`/`@@map` to snake_case tables.
- **Why:** <!-- Your reason. -->
- **Trade-off:** <!-- Raw SQL must quote "Store"; TS code reads store.delivery_fee. -->

## 013 — No `updated_at` for now

- **Decision:** No `updated_at` on Store in the MVP.
- **Alternatives:** `updated_at DateTime @updatedAt`.
- **Why:** <!-- -->
- **Trade-off:** <!-- How hard is it to add later? -->

## 014 — Soft delete for products

- **Decision:** `deleted_at` on Product; `is_available` = temporarily out of stock.
- **Alternatives:** Hard delete.
- **Why:** <!-- What happens to old orders that point to a deleted product? -->
- **Trade-off:** <!-- Every query must exclude deleted rows. -->

## 015 — OrderItem snapshots name and price

- **Decision:** `product_name` and `unit_price` are copied into OrderItem at order time.
- **Alternatives:** Join to Product when reading.
- **Why:** <!-- -->
- **Trade-off:** <!-- -->

## 016 — Order status: state machine + optimistic locking

- **Decision:** Allowed transitions only; `UPDATE ... WHERE id = ? AND status = ?`; 0 rows → "order changed, refresh".
- **Alternatives:** Read the order, check status in code, then update.
- **Why:** <!-- Two staff members tapping at the same moment. -->
- **Trade-off:** <!-- -->

## 017 — Polling + Web Push, no WebSockets

- **Decision:** React Query polling while the dashboard is open + Web Push for alerts.
- **Alternatives:** WebSockets; Server-Sent Events.
- **Why:** <!-- Compute: 100 devices / 10 s. What is the real need — live updates or waking a phone in a pocket? -->
- **Trade-off:** <!-- -->

## 018 — Validation with class-validator

- **Decision:** class-validator DTOs + global `ValidationPipe({ whitelist, forbidNonWhitelisted, transform })`.
- **Alternatives:** Zod with `StandardSchemaValidationPipe` (Nest 12).
- **Why:** <!-- -->
- **Trade-off:** <!-- -->

## 019 — Liveness vs readiness endpoints

- **Decision:** `GET /health` (no dependencies) for the platform's restart check; `GET /ready` checks the database (503 when down).
- **Alternatives:** One endpoint that checks the database.
- **Why:** <!-- If the database is down, does restarting the app fix it? -->
- **Trade-off:** <!-- -->

## 020 — Same Postgres major version locally and in production

- **Decision:** Docker `postgres:18-alpine` locally, Neon Postgres 18 in production. Local port 5433.
- **Alternatives:** Keep 17 locally.
- **Why:** <!-- dev/prod parity. Why 5433? -->
- **Trade-off:** <!-- -->

## 022 — Users and store membership are separate (User + StoreMember)

- **Decision:** `User` = the person (global unique phone, one password, `is_super_admin`). `StoreMember(user_id, store_id, role)` = which store they work in, as OWNER or STAFF. `role` has no default.
- **Alternatives:** One `User` row per store with `store_id` + `role` (nullable `store_id` for the super admin), maybe with a CHECK constraint; one user = one store (global unique phone, no multi-store).
- **Why:** <!-- Haj Mahmoud with two stores: how many passwords in each design? How can "owner without a store" happen in each? -->
- **Trade-off:** <!-- Extra table and join; the guard must check the membership. -->

## 023 — No barcode in the MVP

- **Decision:** `Product` has no `barcode` column for now.
- **Alternatives:** Optional `barcode String?` now (it was in the planned data model).
- **Why:** <!-- What does the MVP need barcodes for? How hard is adding a nullable column later? (YAGNI) -->
- **Trade-off:** <!-- The future "shared catalog by barcode" feature waits. -->

## 024 — Product's category must belong to the same store (composite FK)

- **Decision:** `Category @@unique([id, store_id])`; Product → Category FK on `(category_id, store_id)`. `ON DELETE RESTRICT`: a category with products cannot be deleted.
- **Alternatives:** FK on `category_id` only; check it only in code; `ON DELETE SET NULL`.
- **Why:** <!-- Simulate: product in store S1, category C9 belongs to S2. -->
- **Trade-off:** <!-- Soft-deleted products still block deleting the category. -->

## 025 — Product unit is free text

- **Decision:** `unit String`.
- **Alternatives:** `enum Unit { PIECE, KG, ... }`; a per-store `Unit` table.
- **Why:** <!-- -->
- **Trade-off:** <!-- "كيلو" / "kg" / "Kg" for the same thing; how will the UI reduce it? -->

## 021 — Free hosting for now: Render + Neon

- **Decision:** Render free web service + Neon free Postgres, deployed early ("walking skeleton").
- **Alternatives:** Render Postgres (expires after 30 days); a VPS; paid plans.
- **Why:** <!-- Why deploy before any feature? Why not Render's database? -->
- **Trade-off:** <!-- Both sleep when idle. Revisit before the pilot store goes live. -->
