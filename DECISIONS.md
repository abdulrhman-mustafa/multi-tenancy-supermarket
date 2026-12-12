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

## 026 — Orders can't mix stores (composite FKs on Customer, Order, OrderItem)

- **Decision:** `OrderItem` has its own `store_id`. Composite FKs: Order `(customer_id, store_id)` → Customer, OrderItem `(order_id, store_id)` → Order, OrderItem `(product_id, store_id)` → Product. Each referenced table has `@@unique([id, store_id])`.
- **Alternatives:** Plain FKs and check `store_id` only in code; no `store_id` on OrderItem (reach the store through the order).
- **Why:** <!-- Simulate: order #15 of Haj Mahmoud with Haj Sayed's Coca-Cola. Why was linking only the product not enough? -->
- **Trade-off:** <!-- An extra column and extra unique indexes. -->

## 027 — Order status, source and fulfillment are enums, with no guessing defaults

- **Decision:** `enum Status` (NEW … CANCELLED, default NEW), `enum Source` (WEBSITE, WHATSAPP, PHONE), `enum Fulfillment` (PICKUP, DELIVERY). `source` and `fulfillment` are required with no default.
- **Alternatives:** `String` columns; `@default(PICKUP)` / `@default(WHATSAPP)`; only two sources (storefront / manual).
- **Why:** <!-- "delivry" and null: where do those orders end up? Why is NEW the only safe default? Why split manual into WHATSAPP and PHONE? -->
- **Trade-off:** <!-- Adding a value needs a migration. PHONE is waiting for the pilot owner's answer. -->

## 028 — Every order has a customer; walk-in sales are out of scope

- **Decision:** `customer_id` is required. No `IN_PERSON` source.
- **Alternatives:** Nullable `customer_id` for anonymous orders; an `IN_PERSON` source for people buying at the counter.
- **Why:** <!-- What problem does this project solve? Who would we call when a delivery fails? -->
- **Trade-off:** <!-- The system is not a POS; counter sales aren't recorded. -->

## 029 — Quantities are integers in the smallest unit (pieces, grams, millilitres)

- **Decision:** `enum Unit { PIECE, GRAM, MILLILITER }` as `unit_type` on Product, copied to OrderItem as a snapshot. `quantity` is an `Int` in that unit (1.5 kg of rice = `1500`). `unit` stays free text for display ("كرتونة 30").
  The price of a GRAM product is per kilo; `line_total = floor(price × grams / 1000)`.
- **Alternatives:** Whole pieces only for the MVP (first chosen, then changed the same day); `Decimal` quantity; `String` quantity; KILOGRAM and LITER values in the enum.
- **Why:** Not `String`, because you can't calculate the price with it.
  <!-- Why did you change your mind and add grams now? Why only the smallest units (GRAM, not KILOGRAM)? Why snapshot unit_type on OrderItem? -->
- **Why (price per kilo, rounding down):** Round down (`floor`) so the customer wins, and we stay fair with them.
- **Trade-off:** <!-- The shop loses up to 1 piaster per weighed item. Where must this rule live so the storefront and the server always show the same total? -->

## 030 — Who created an order is kept forever (created_by_user_id ON DELETE RESTRICT)

- **Decision:** `Order.created_by_user_id` is nullable (null = storefront order) with `onDelete: Restrict`. When an employee leaves, delete their `StoreMember` row, not their `User`.
- **Alternatives:** Prisma's default for optional relations (`ON DELETE SET NULL`); no `created_by_user_id` column.
- **Why:** So if an employee is removed, we still know who created each order.
- **Trade-off:** Users who created orders can never be deleted from the database.

## 031 — Auth with @nestjs/jwt + argon2, written by hand

- **Decision:** `@nestjs/jwt` for signing tokens, `argon2` for passwords; login, store selection, refresh and guards written by hand.
- **Alternatives:** `@nestjs/authentication` + `@nestjs/authorization` (first-party, version 0.1, refresh rotation built in, scrypt hashing); Passport.
- **Why:** <!-- Your words: "to understand every line, and it's proven". -->
- **Trade-off:** <!-- More code to write and test; refresh-token rotation and reuse detection are on you. -->

## 032 — Short access token, stored refresh token

- **Decision:** Access token lives `JWT_ACCESS_TTL_SECONDS` (900 s), is never stored and can't be revoked. Refresh token is long, random, stored as a SHA-256 hash in `RefreshToken` with `store_id`, `expires_at` and `revoked_at`.
- **Alternatives:** One long-lived access token (e.g. 1 day); refresh token as a JWT with no table; delete revoked rows instead of `revoked_at`; argon2 for the refresh token hash.
- **Why:** <!-- The stolen phone: how do you lock it out? Why SHA-256 and not argon2 here? -->
- **Trade-off:** <!-- A database lookup on every refresh; a stolen access token still works for up to 15 minutes. -->
