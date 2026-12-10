# Multi-tenant Supermarket Ordering System

Full background, decisions with reasoning, build plan and current status: see `docs/PROJECT_CONTEXT.md`.

## Project
White-label ordering system for small neighborhood supermarkets in rural Egypt.
- Shop owner manages orders from a regular Android phone (mobile-first dashboard, PWA).
- Customers order via WhatsApp / phone today. The system must work even if customers never use the storefront:
  the owner can enter WhatsApp/phone orders manually in under 20 seconds.
- Customers can also scan a QR code in the shop to open the storefront, order from home, and pick up or get delivery.
- Scale: ~15 orders per store at peak (after Maghrib), max ~100 stores → ~3000 orders/day total. Keep it simple: a modular monolith.

## Repo layout
- `api/` → NestJS 12 (ESM, Vitest, oxlint). Relative imports end with `.js`.
- `web/` → Next.js + React Query (not created yet). Storefront at `/s/[slug]`, dashboard at `/dashboard`.
- `docker-compose.yml` → PostgreSQL 18 for local development (same major version as production on Neon).

## Stack decisions
- PostgreSQL (relational data, money, constraints, transactions). Not MongoDB.
- Prisma ORM **7** (driver adapter `@prisma/adapter-pg`, `prisma.config.ts`, client generated into the project). Do not use Prisma 6 syntax.
- New orders: React Query polling (`refetchInterval`) + Web Push. No WebSockets / Redis for the MVP.

## Data model rules
- Entities: Store (tenant), User, Customer, Category, Product, Order, OrderItem.
- Every tenant table has `store_id`. `store_id` always comes from the authenticated user's token on the server, never from the request body/query.
- Customer belongs to one store (no login; identified by phone, unique per store).
- Money is stored as **Int in piasters** (12.50 EGP = 1250). Never Float.
- Products use soft delete (`deleted_at`); `is_available` means temporarily out of stock.
- OrderItem snapshots `product_name` and `unit_price` at order time.
- `order_number` is per store: `unique(store_id, order_number)`, generated atomically from `Store.last_order_number` inside a transaction.
- Order status changes use a state machine and an atomic `UPDATE ... WHERE id = ? AND status = ?` (optimistic locking).
- Never trust the client: the server computes prices, totals and delivery fees from the database and validates that products belong to the store, are not deleted and are available, and that quantity is a positive integer within a limit.

## How to work with me (the developer) — IMPORTANT
I am using this project to get stronger as an engineer, not just to ship code.
- For the core parts (Prisma schema, tenant scoping guard, roles guard, order creation, order status changes):
  do NOT write the code for me. Review my code, point out problems, ask me questions, and explain the "why".
- For setup, config and boilerplate you may write the code, but explain what each part does.
- Before suggesting a solution, ask me what I think first.
- Never produce code I cannot explain line by line.
- Record important decisions in `DECISIONS.md` (decision, alternatives, why, trade-off) — I write them myself.