# Decisions

Important technical and product decisions, why I made them, and what they cost.
Format for each: **Decision · Alternatives · Why · Trade-off**.

> Written by Abdulrahman.

---

## 001 — Store money as integer piasters

- **Decision:** Every money column is an `Int` holding piasters (12.50 EGP → `1250`).
- **Alternatives:** `Float` / `Double`; `Decimal(10,2)`.
- **Why:** Float is not exact. In Node, `0.1 + 0.2 = 0.30000000000000004`. On one price you don't see it, but when you add up a month of orders the report doesn't match the real money.
  `Decimal` is exact too, but Prisma gives it back as a `Decimal` object, so `+` doesn't work (you write `a.plus(b)`), and in JSON it comes as a string.
  An `Int` is exact, fast, and a normal `number` in TypeScript.
- **Trade-off:** I must divide by 100 every time I show a price, and multiply by 100 every time I read one from a form. If I forget once, the price shows 100× too big or too small.

---

## 002 — PostgreSQL, not MongoDB

- **Decision:** PostgreSQL.
- **Alternatives:** MongoDB.
- **Why:** My data is very relational: store → orders → order items → products, store → customers. I need foreign keys and `unique` constraints so the database itself protects the data (for example `unique(store_id, order_number)` and the composite FKs between stores). I need real transactions when I create an order (counter + order + items together). I store money as exact integers. All of this is where Postgres is strong.
- **Trade-off:** The schema is fixed. Every change needs a migration, and I have to plan the tables before I write code.

---

## 003 — Modular monolith

- **Decision:** One NestJS app, split into modules.
- **Alternatives:** Microservices.
- **Why:** I did the numbers. A shop gets about 15 orders at peak. Even with 100 shops that's around 3000 orders per day, which is tiny for one server. Microservices would give me many deploys, network calls between services and harder debugging, for a load I don't have. Modules (auth, stores, products, orders) keep the code organized, and I can split later if I really need to.
- **Trade-off:** Everything is deployed together, so a bug in one module can take down the whole app. I can't scale one part alone.

---

## 004 — Prisma 7 (not 6, not 8)

- **Decision:** Prisma ORM 7 with the `@prisma/adapter-pg` driver adapter.
- **Alternatives:** Prisma 6 (Rust query engine); Prisma 8 (newest, the default for new apps since late 2026); TypeORM / Drizzle.
- **Why:** Prisma 6 ships a Rust engine binary, and you have to think about binary targets when you deploy. Prisma 7 has no Rust engine, uses a normal Postgres driver, and the NestJS docs use it. Prisma 8 is very new; most guides and examples are still for 7, and I want boring, well-documented tools. I already use Prisma's style of schema and types.
- **Trade-off:** Prisma 7 changed a lot from 6 (`prisma.config.ts`, driver adapter, client generated inside the project, `migrate dev` doesn't run `generate`). Old tutorials and AI answers often give Prisma 6 code that doesn't work. Later I will need to upgrade to 8.

---

## 005 — `store_id` on every tenant table, taken from the token

- **Decision:** Every tenant table has `store_id`; on dashboard requests it comes from the JWT on the server, never from the body/query.
- **Alternatives:** Send `store_id` from the client; a database (schema) per store.
- **Why:** Anything that comes from the client can be changed. If the store id came from the request, Haj Mahmoud (store 7) could open DevTools, change it to 8, and see the orders and customers of the store next to him. This bug is called IDOR. The server must take the store from something the user can't edit: the signed token.
  A database or schema per store is much more work for small shops (see 033).
- **Trade-off:** I must never forget the `store_id` filter in any query. One forgotten `where` leaks data. So I don't want to rely on remembering it: it should be added in one central place (guard + data layer), and I'll have a test where a user of store A asks for an order of store B and gets 404.

---

## 006 — Store `id` is UUID v7

- **Decision:** `@default(uuid(7)) @db.Uuid`.
- **Alternatives:** `Int @default(autoincrement())`; UUID v4.
- **Why:** With auto-increment ids, someone can guess the next id (`/stores/8`, `/stores/9`) and they also show how many rows we have. UUIDs can't be guessed. But this is NOT the real protection; the real protection is checking who the user is (005). I picked v7 and not v4 because v7 starts with the time, so new rows go to the end of the index, which is better for the database than random v4 values.
- **Trade-off:** 16 bytes instead of 4, and long ids are hard to read when I debug. Humans never see them: customers see `order_number`.

---

## 007 — New stores start inactive

- **Decision:** `is_active @default(false)`; the super admin activates a store.
- **Alternatives:** Active immediately on sign-up.
- **Why:** A new store is not ready on day one: products, prices, delivery fee and the QR code must be set up first. I don't want customers to open a half-empty storefront. Also, for now I add every store myself, so I decide when it goes live.
- **Trade-off:** One manual step for every new store. If the shops grow a lot, I'll need a self sign-up flow.

---

## 008 — `delivery_fee` is required, with no default

- **Decision:** `delivery_fee Int` (not nullable, no default). Every store offers both delivery and pickup; the customer chooses per order.
- **Alternatives:** `@default(0)`; nullable (`null` = not set yet).
- **Why:** The admin knows the fee when the store is registered. With `@default(0)`, if someone forgets it, the store silently gets free delivery and loses money without anyone noticing. With no default, forgetting it is an error right away. Nullable would make me check for `null` in every total calculation.
- **Trade-off:** Every place that creates a store must send the fee.

---

## 009 — `free_delivery_min` is nullable

- **Decision:** `free_delivery_min Int?` — `null` means no free delivery.
- **Alternatives:** Required `Int`, using `0` for "no free delivery".
- **Why:** I tried it on paper: an order of 50 EGP and `free_delivery_min = 0`. 50 ≥ 0, so delivery is free. That means `0` = "every order is free", the opposite of what I wanted. `null` clearly means "this store has no free delivery".
- **Trade-off:** Every total calculation must handle `null` first.

---

## 010 — Per-store order number from a counter on Store

- **Decision:** `Store.last_order_number @default(0)`, incremented with an atomic `UPDATE ... RETURNING` inside the order transaction, plus `unique(store_id, order_number)`.
- **Alternatives:** `SELECT max(order_number) + 1`; show the global `id`.
- **Why:** With `max + 1`, two orders at the same moment both read 14 and both save 15. That's a race condition. With one `UPDATE ... RETURNING`, the database locks the store row while it updates, so the second order waits and gets 16. The `unique` is the last line of defense if there is ever a bug. The default is 0 so the first order gets number 1. I don't show the global `id` because customers need a short number ("order 15"), and the id would also show how busy the whole platform is.
- **Trade-off:** Orders of the same store are created one at a time (they wait for the row lock). With ~15 orders at peak, that's nothing.

---

## 011 — Timestamps are `timestamptz(3)`

- **Decision:** `created_at DateTime @default(now()) @db.Timestamptz(3)`.
- **Alternatives:** `timestamp(3)` (Prisma's default, no time zone); precision 6.
- **Why:** `timestamptz` stores a real moment in time (UTC), so "end of day in Cairo" reports are correct no matter where the server runs. Precision 3 is milliseconds, the same as a JavaScript `Date`; more precision would be lost in JS anyway.
- **Trade-off:** When I group by day, I must convert to Cairo time first, or orders after midnight UTC land on the wrong day.

---

## 012 — snake_case names, no `@map`

- **Decision:** Prisma fields in snake_case and the model name as the table name (`"Store"`), without `@map` / `@@map`.
- **Alternatives:** camelCase in code + `@map`/`@@map` to snake_case tables.
- **Why:** I wanted one name for each column, the same in the database and in the code, so I don't keep two names in my head, and the schema stays short.
- **Trade-off:** My TypeScript reads `store.delivery_fee`, which is not normal TS style, and relation fields are camelCase (`storeMembers`), so the style is mixed. In raw SQL I must write `"Store"` with quotes. Changing this later means renaming every table and column, so it's a decision I live with.

---

## 013 — No `updated_at` for now

- **Decision:** No `updated_at` on Store in the MVP.
- **Alternatives:** `updated_at DateTime @updatedAt`.
- **Why:** Nothing in the MVP needs it yet, and I prefer not to add things "just in case".
- **Trade-off:** When I debug, I can't see when a row was last changed. Adding it later is a small migration.

---

## 014 — Soft delete for products

- **Decision:** `deleted_at` on Product; `is_available` = temporarily out of stock.
- **Alternatives:** Hard delete.
- **Why:** Old orders point to products. If I really delete a product, the database refuses (FK), or with a cascade it deletes items from old orders, which breaks history and reports. With `deleted_at`, the product disappears from the store and the dashboard but old orders stay correct. `is_available` and `deleted_at` are two different things: "out of stock, will come back" vs "removed for good".
- **Trade-off:** Every product query must exclude deleted rows, and if I forget, deleted products show up. If the owner adds the same product again, the UI should ask "restore the old one?" so sales reports don't split into two products.

---

## 015 — OrderItem snapshots name and price

- **Decision:** `product_name` and `unit_price` are copied into OrderItem at order time.
- **Alternatives:** Join to Product when reading.
- **Why:** Prices and names change. If yesterday's order read the price from Product, it would show today's price and the totals would be wrong. An order must show exactly what the customer bought and paid.
- **Trade-off:** The name and price are stored twice. That's on purpose.

---

## 016 — Order status: state machine + optimistic locking

- **Decision:** Allowed transitions only; `UPDATE ... WHERE id = ? AND status = ?`; 0 rows → "order changed, refresh".
- **Alternatives:** Read the order, check status in code, then update.
- **Why:** The owner and a staff member can tap at the same second: one taps "cancelled", the other "out for delivery". If I read first and update after, both read "preparing", both pass the check, and a cancelled order goes out. When the check and the update are one SQL statement, only one of them wins, and the other gets 0 rows. The state machine also blocks moves that make no sense, like delivered → cancelled.
- **Trade-off:** The UI must handle "this order changed, refresh". I must keep the list of allowed transitions in one place.

---

## 017 — Polling + Web Push, no WebSockets

- **Decision:** React Query polling while the dashboard is open + Web Push for alerts.
- **Alternatives:** WebSockets; Server-Sent Events.
- **Why:** I was afraid polling would crash the server, so I did the numbers. Only shop dashboards poll, not customers: 100 devices every 10 s is about 10 requests per second, which is nothing. WebSockets on a normal Android phone with weak internet in the village means reconnect code, catching up on missed orders (which is polling anyway), and pub/sub if I ever have more than one server. And the real need is different: the owner is standing in the shop with the phone in his pocket and the screen off. Neither polling nor WebSockets helps there. He needs a notification with sound, like WhatsApp. That's Web Push.
- **Trade-off:** Up to ~10 s delay while the screen is open (fine for groceries). Web Push needs a service worker, the user's permission, and behaves differently on some phones.

---

## 018 — Validation with class-validator

- **Decision:** class-validator DTOs + global `ValidationPipe({ whitelist, forbidNonWhitelisted, transform })`.
- **Alternatives:** Zod with `StandardSchemaValidationPipe` (Nest 12).
- **Why:** It's the standard way in the NestJS docs and I already use it at work. `whitelist` removes any field that is not in the DTO, so if a customer sends `price` or `total` in the order request, it never reaches my code. `forbidNonWhitelisted` turns that into a 400 error, which I tested.
- **Trade-off:** Lots of decorators, and the DTO class and its TypeScript type can drift apart. With Zod the type comes from the schema itself.

---

## 019 — Liveness vs readiness endpoints

- **Decision:** `GET /health` (no dependencies) for the platform's restart check; `GET /ready` checks the database (503 when down).
- **Alternatives:** One endpoint that checks the database.
- **Why:** `/health` answers "is the process alive?". Render calls it, and if it fails, Render restarts the app. If `/health` also checked the database and the database went down for 2 minutes, Render would restart the app again and again (a restart loop), and restarting doesn't fix the database. So `/health` checks nothing outside the process. `/ready` answers "can I serve real requests now?" and checks the database.
- **Trade-off:** Two endpoints to understand and keep. The platform must call the right one.

---

## 020 — Same Postgres major version locally and in production

- **Decision:** Docker `postgres:18-alpine` locally, Neon Postgres 18 in production. Local port 5433.
- **Alternatives:** Keep 17 locally.
- **Why:** Dev/prod parity: if it works on my machine, it should work in production, without version surprises in SQL or migrations. Port 5433 because a Postgres I installed on Windows before already uses 5432.
- **Trade-off:** When Neon upgrades, I have to upgrade my Docker image too.

---

## 021 — Free hosting for now: Render + Neon

- **Decision:** Render free web service + Neon free Postgres, deployed early ("walking skeleton").
- **Alternatives:** Render Postgres (expires after 30 days); a VPS; paid plans.
- **Why:** I deployed before writing any feature, so deploy problems (env vars, ports, migrations, build) show up while the app is still small and easy to fix. Now every push to `main` deploys and runs the migrations. I didn't use Render's free database because it expires after 30 days. Neon's free plan is enough for development.
- **Trade-off:** Render's free service sleeps after 15 minutes without traffic and takes about a minute to wake up. A customer scanning the QR at night would wait a minute and probably leave. Render says free instances are not for production, and files saved on the server (like product images) are lost on every restart. Neon's free database also sleeps after 5 minutes, but wakes up fast. **Before the pilot store goes live I must move the API to a paid plan or a VPS**, and keep product images somewhere else.

---

## 022 — Users and store membership are separate (User + StoreMember)

- **Decision:** `User` = the person (global unique phone, one password, `is_super_admin`). `StoreMember(user_id, store_id, role)` = which store they work in, as OWNER or STAFF. `role` has no default.
- **Alternatives:** One `User` row per store with `store_id` + `role` (nullable `store_id` for the super admin), maybe with a CHECK constraint; one user = one store (global unique phone, no multi-store).
- **Why:** If Haj Mahmoud owns two stores, the first design gives him two accounts and two passwords. A nullable `store_id` also allows "an owner with no store", which makes no sense. With `StoreMember`, one person has one login, can work in many stores with a different role in each, and the bad states can't even be written to the database. `role` has no default so a forgotten role is an error, not a silent OWNER.
- **Trade-off:** One more table and one more join. The guard must check the membership, not just the user.

---

## 023 — No barcode in the MVP

- **Decision:** `Product` has no `barcode` column for now.
- **Alternatives:** Optional `barcode String?` now (it was in the planned data model).
- **Why:** Nothing in the MVP uses barcodes. Adding a nullable column later is a small, safe migration. I don't build for "maybe" (YAGNI).
- **Trade-off:** The shared product catalog idea (a new store picks products from a ready list) will need barcodes, so this comes back when I build that.

---

## 024 — Product's category must belong to the same store (composite FK)

- **Decision:** `Category @@unique([id, store_id])`; Product → Category FK on `(category_id, store_id)`. `ON DELETE RESTRICT`: a category with products cannot be deleted.
- **Alternatives:** FK on `category_id` only; check it only in code; `ON DELETE SET NULL`.
- **Why:** On paper: a product in store S1 with category C9 that belongs to store S2. A normal FK only checks that C9 exists, so it accepts it, and S1's product shows up inside S2's category. A bug or an edited request is enough. With the composite FK the database checks that the category exists **and** is in the same store. Checks in code can be forgotten; the database can't forget.
- **Trade-off:** A category that has products can't be deleted, even if those products are soft-deleted. The UI must move the products to another category first. `SET NULL` won't work here: it would try to set `store_id` to null too, and `store_id` is required.

---

## 025 — Product unit is free text

- **Decision:** `unit String`.
- **Alternatives:** `enum Unit { PIECE, KG, ... }`; a per-store `Unit` table.
- **Why:** This field is only a label for people: "كرتونة 30", "زجاجة 1.5 لتر", "كانز 330 مل". Shops describe packages in too many ways for an enum. The math doesn't use it; it uses `unit_type` (see 029).
- **Trade-off:** The same thing can be written in different ways ("كيلو", "kg", "ك"). The UI can suggest common labels to reduce that.

---

## 026 — Orders can't mix stores (composite FKs on Customer, Order, OrderItem)

- **Decision:** `OrderItem` has its own `store_id`. Composite FKs: Order `(customer_id, store_id)` → Customer, OrderItem `(order_id, store_id)` → Order, OrderItem `(product_id, store_id)` → Product. Each referenced table has `@@unique([id, store_id])`.
- **Alternatives:** Plain FKs and check `store_id` only in code; no `store_id` on OrderItem (reach the store through the order).
- **Why:** Same idea as 024, for the whole order chain. Example: order #15 of Haj Mahmoud with Haj Sayed's Coca-Cola in it. Linking only the product is not enough, because the database must compare the product's store with the order's store. `OrderItem` needs its own `store_id` so both FKs can use the same column: the order and the product must have that same store, or the insert fails.
- **Trade-off:** One extra column and extra unique indexes. It's a little more to think about when writing inserts.

---

## 027 — Order status, source and fulfillment are enums, with no guessing defaults

- **Decision:** `enum Status` (NEW … CANCELLED, default NEW), `enum Source` (WEBSITE, WHATSAPP, PHONE), `enum Fulfillment` (PICKUP, DELIVERY). `source` and `fulfillment` are required with no default.
- **Alternatives:** `String` columns; `@default(PICKUP)` / `@default(WHATSAPP)`; only two sources (storefront / manual).
- **Why:** With strings, a typo like `"delivry"` is saved, and that order never shows up in any filter. Enums make the database refuse wrong values. `NEW` is the only safe default because every order really starts as new. A default for fulfillment or source would be a guess, and a wrong guess (pickup instead of delivery) means a customer waiting at home. I split manual orders into WHATSAPP and PHONE to learn where orders really come from.
- **Trade-off:** Adding a new value needs a migration. `PHONE` depends on the pilot owner's answer about how many orders are calls.

---

## 028 — Every order has a customer; walk-in sales are out of scope

- **Decision:** `customer_id` is required. No `IN_PERSON` source.
- **Alternatives:** Nullable `customer_id` for anonymous orders; an `IN_PERSON` source for people buying at the counter.
- **Why:** This project organizes remote orders (WhatsApp, calls, storefront). Those always have a customer, and we need their phone to call them when a delivery has a problem. Counter sales are a different product.
- **Trade-off:** The system is not a POS, so sales at the counter aren't recorded and the daily report is not the shop's full income.

---

## 029 — Quantities are integers in the smallest unit (pieces, grams, millilitres)

- **Decision:** `enum Unit { PIECE, GRAM, MILLILITER }` as `unit_type` on Product, copied to OrderItem as a snapshot. `quantity` is an `Int` in that unit (1.5 kg of rice = `1500`). `unit` stays free text for display ("كرتونة 30").
  The price of a GRAM product is per kilo, and the price of a MILLILITER product is per liter; `line_total = floor(price × quantity / 1000)`.
- **Alternatives:** Whole pieces only for the MVP (first chosen, then changed the same day); `Decimal` quantity; `String` quantity; KILOGRAM and LITER values in the enum.
- **Why:** Not `String`, because you can't calculate the price with it.
  I first said "pieces only", but real shops sell cheese and rice by weight, and a customer asks for a quarter kilo. `0.25` doesn't fit in an `Int`. I didn't want `Decimal` for the same reasons as money (001), so I used the same trick: store it in the smallest unit. Only GRAM and MILLILITER, because if I also had KILOGRAM, the same amount could be saved two ways (1 kg or 1000 g). `unit_type` is copied to OrderItem so old orders keep their meaning if a product changes from pieces to grams.
- **Why (price per kilo, rounding down):** Round down (`floor`) so the customer wins, and we stay fair with them.
- **Trade-off:** The shop can lose up to 1 piaster per weighed item. This rule must live in one function on the server only; the storefront shows the total the server calculated, so both never disagree.

---

## 030 — Who created an order is kept forever (created_by_user_id ON DELETE RESTRICT)

- **Decision:** `Order.created_by_user_id` is nullable (null = storefront order) with `onDelete: Restrict`. When an employee leaves, delete their `StoreMember` row, not their `User`.
- **Alternatives:** Prisma's default for optional relations (`ON DELETE SET NULL`); no `created_by_user_id` column.
- **Why:** So if an employee is removed, we still know who created each order.
- **Trade-off:** Users who created orders can never be deleted from the database.

---

## 031 — Auth with @nestjs/jwt + argon2, written by hand

- **Decision:** `@nestjs/jwt` for signing tokens, `argon2` for passwords; login, store selection, refresh and guards written by hand.
- **Alternatives:** `@nestjs/authentication` + `@nestjs/authorization` (first-party, version 0.1, refresh rotation built in, scrypt hashing); Passport.
- **Why:** I want to understand every line of the auth, because it's the most important security part and the thing interviews ask about. `@nestjs/jwt` and `argon2` are small and proven. The new first-party packages are version 0.1, too new for me to trust. Passport adds a layer of strategies that hides what's happening.
- **Trade-off:** More code to write and test. Refresh token rotation and reuse detection are my job, and a mistake here is a security bug.

---

## 032 — Short access token, stored refresh token

- **Decision:** Access token lives `JWT_ACCESS_TTL_SECONDS` (900 s), is never stored and can't be revoked. Refresh token is long, random, stored as a SHA-256 hash in `RefreshToken` with `store_id`, `expires_at` and `revoked_at`.
- **Alternatives:** One long-lived access token (e.g. 1 day); refresh token as a JWT with no table; delete revoked rows instead of `revoked_at`; argon2 for the refresh token hash.
- **Why:** The access token is checked only by its signature, with no database (stateless). That's fast, but it means I can't cancel it. So it must be short: if it's stolen, it works for 15 minutes at most. The refresh token lives for days, so I must be able to cancel it (phone stolen, employee removed, logout). That's why it's in a table, with `revoked_at` instead of deleting it, so I keep the history.
  It's saved as a hash, so if the database leaks, the attacker gets hashes, not tokens. SHA-256 and not argon2: passwords are short and chosen by people, so they need a slow hash to stop guessing. The refresh token is long and random, so guessing is impossible anyway; a fast hash is enough, and the same token always gives the same hash, so I can find it with a unique index. argon2 adds a random salt, so I couldn't look it up.
  When a member is removed, I revoke their refresh tokens in the same transaction, and `/auth/refresh` also checks that the user is still a member of the store (two checks, in case one is forgotten).
- **Trade-off:** A database lookup on every refresh. A stolen access token still works for up to 15 minutes (a removed employee is blocked at once, see 034).

---

## 033 — Multi-tenant with one shared database, not single-tenant

- **Decision:** One app and one database for all stores. Every row has `store_id` (shared schema). A store is a row in `Store`, not a new server.
- **Alternatives:**
  - Single-tenant: a separate server and database for every store.
  - Multi-tenant with a schema per store, or a database per store.
  - Hybrid: shared for small shops, a separate copy for a big customer.
- **Why:** My customers are small shops paying around 250 EGP a month. I did the numbers for 100 stores:
  - Single-tenant means 100 servers and 100 databases. The hosting alone would cost more than the shops pay.
  - Fixing one bug means deploying 100 times, and running every migration 100 times. If one fails, that store is on a different version. After a year: "which version is Haj Sayed on?"
  - Adding a new store means a new server, a new database and a deploy. In multi-tenant it's one new row.
  - I'm one person. With 100 separate copies, running them would be my whole job and I'd have no time to build the product.

  Load is not a reason either: 100 stores × ~15 orders at peak is small for one database, and a shared app can grow by adding servers behind a load balancer.

  "An update goes to every store" is mostly a good thing: one fix, and all stores get it. When one store needs something different, I don't need a separate copy:
  - per-store settings, like I already do with `delivery_fee`, `free_delivery_min` and `logo_url`;
  - feature flags for new features (on for one store, off for the others);
  - turn a new feature on for the pilot store first, then for everyone (canary release).
- **When single-tenant (or hybrid) would be right:** a big customer (for example a chain with 50 branches) who pays for their own server or needs many custom changes; a law that forces data to be separate; or one store getting so big it slows down the others (noisy neighbor). Even then, I would move only that customer to its own copy and keep the small shops shared.
- **Trade-off:** Data isolation is my responsibility, not something I get for free. One bug can show one store's data to another, so I protect it in layers: `store_id` from the token (005), central tenant scoping, composite FKs in the database (024, 026), and tests with two stores in the seed. A bad deploy or a slow query can also affect every store at once, so tests and a careful rollout matter more.

---

## 034 — The database decides membership and role on every request, not the token

- **Decision:** The access token carries only `{ sub, type: "access", store_id }`. No `role`. On every request the guard loads the `StoreMember` row for (`sub`, `store_id`) and reads the role from it. No row → 401/403.
- **Alternatives:** Put `role` in the token and trust it until it expires (revoke refresh tokens on removal); shorter access token TTL.
- **Why:** So a removed employee does not keep working.
- **Trade-off:** One extra query on every request.

---

## 035 — Login with store selection (one store → access token, many → selection token)

- **Decision:** After the password check, login loads the user's `StoreMember` rows:
  - 0 stores → 403. Super admin → 403 for now (no admin panel yet).
  - 1 store → `{ accessToken }` right away.
  - 2+ stores → `{ selectionToken, stores }`. The selection token is `{ sub, type: "store_selection" }`, lives 5 minutes, and is only accepted by `POST /auth/select-store`, which checks the `StoreMember` row before issuing the access token.
  - Every token has a `type`, and every guard accepts only its own type.
- **Alternatives:** Always ask for the store (even with one store); send `storeId` with the phone and password in one request; no temporary token (select-store trusts the `storeId` alone).
- **Why:** Ahmed gets a token right away, and Haj Mahmoud chooses the store first. The temporary token proves he entered the right password, and `type` stops it from being used as an access token (token confusion).
- **Trade-off:** More work on both sides. The mobile app needs a store-selection screen, and owners with more than one store make one extra request to log in. The server needs one more endpoint (`select-store`) and a second token type that every guard must check, so more code to write and test.

---

## 036 — What STAFF can do vs OWNER only (least privilege)

- **Decision:**
  - **STAFF and OWNER:** see orders, change an order's status, cancel an order, enter a WhatsApp/phone order by hand, mark a product as temporarily out of stock (`is_available`).
  - **OWNER only:** add, edit (price) and delete products; add and edit categories; sales reports; store settings (delivery fee, store info); add or remove staff.
- **Alternatives:** STAFF can do everything except staff and settings; one role only (everyone is OWNER).
- **Why:** So Ahmed can't play with prices and products. Daily work (orders, out of stock) must not stop when Haj Mahmoud is away, so STAFF keeps those.
- **Trade-off:** If a price is wrong while Haj Mahmoud is away, Ahmed can't fix it, and every order at the wrong price is a big loss. Workaround: Ahmed marks the product as out of stock (`is_available`) until the owner fixes the price.
