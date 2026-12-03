# PricePulse — System Architecture Plan

**Version:** 1.0 (Phase 0)  
**Target Marketplaces:** Amazon India (`amazon.in`) & Flipkart (`flipkart.com`)  
**Currency Model:** Indian Rupee (`INR`), stored strictly as integer **paise** (`1 INR = 100 paise`).

---

## 1. Architectural Overview & System Boundaries

PricePulse is an event-driven, decoupled price-monitoring and alerting platform designed for reliability, strict data integrity, and security-by-design.

```
                         +-----------------------------+
                         |   React + Vite + TS (web)   |
                         |  Tailwind / Motion / Recharts|
                         +--------------+--------------+
                                        | HTTP/REST + SSE
                                        v
+------------------+     +--------------+--------------+     +-----------------------+
| Telegram Bot API |<----+     Express 5 API (api)     +---->|   MySQL 8.4 LTS       |
| & SMTP (Email)   |     |  Zod Validation / Helmet    |     |  products, snapshots, |
+--------+---------+     +----+-------------------+----+     |  alerts, deliveries,  |
         ^                    |                   ^          |  processed_events     |
         |                    | produce           | consume  +-----------+-----------+
         |                    v                   |                      ^
+--------+---------+     +----+-------------------+----+                 |
| Notifier Service |<----+   Apache Kafka (KRaft Mode) +<----------------+
|  (apps/notifier) |     |  pricepulse.scrape.requested|  produce/consume
+------------------+     |  pricepulse.price.updated   |
                         |  pricepulse.alerts.dlq      |<----+ Extraction Worker     |
                         +-----------------------------+     | (apps/worker)         |
                                                             | Cheerio -> Playwright |
                                                             +-----------------------+
```

### Design Principles
1. **Untrusted Content Isolation:** HTML fetching and Playwright browser execution run solely in `apps/worker`, never inside `apps/api` or `apps/notifier`.
2. **Database as Source of Truth, Kafka as Event Backbone:** State transitions persist in MySQL 8.4 LTS first; Kafka propagates events with explicit `eventId` keys and transactional consumer idempotency.
3. **Honest Provenance:** Every price check records exact extraction method (`cheerio` or `playwright`) and outcome (`live`, `blocked`, `rate_limited`, `unavailable`, `error`). Mock/test data never enters production state.
4. **Integer Money Math:** Every monetary value (`price_paise`, `mrp_paise`, `target_price_paise`) is an integer (`BIGINT UNSIGNED`). Discount and drop thresholds use integer basis points (`bps`, where `100 bps = 1.00%`).

---

## 2. Repository Layout (Monorepo)

Managed via **npm workspaces** with a single committed `package-lock.json` and shared TypeScript project references:

```text
price_tracker/
├── AGENTS.md                       # Permanent engineering & security rules
├── PROJECT_STATUS.md               # Phase progress, ADRs, verified status
├── docs/
│   └── ARCHITECTURE.md             # This architecture specification
├── package.json                    # Root workspace scripts & engines (>=22.0.0)
├── package-lock.json               # Pinned dependency lockfile
├── tsconfig.base.json              # Shared strict TypeScript compiler options
├── eslint.config.mjs               # Shared flat ESLint config
├── .env.example                    # Non-secret environment template
├── compose.yaml                    # Local/prod-like MySQL 8.4, Kafka KRaft, & apps
├── packages/
│   └── shared/                     # Strict domain types, Zod schemas, money & URL utils
│       ├── src/
│       │   ├── money.ts            # Paise <-> INR formatting, bps drop math
│       │   ├── marketplace.ts      # Amazon.in / Flipkart URL canonicalizer & SSRF guard
│       │   ├── schemas/            # Zod schemas (HTTP, Kafka events, env, extraction)
│       │   ├── logger.ts           # Pino structured logger with secret redaction
│       │   └── errors.ts           # Typed operational error hierarchy
│       └── test/
├── apps/
│   ├── api/                        # Express 5 REST API + SSE hub + SQL migrations
│   │   ├── migrations/             # Ordered SQL migration scripts (001_init.sql, ...)
│   │   └── src/
│   │       ├── config/             # Zod-validated runtime configuration
│   │       ├── db/                 # mysql2/promise pool, query helpers, repositories
│   │       ├── kafka/              # Producer & SSE-bridge consumer
│   │       ├── middleware/         # Helmet, CORS, rate-limit, Zod validator, error handler
│   │       ├── routes/             # /health, /products, /alerts, /notifications, /events
│   │       └── sse/                # Active SSE client registry & heartbeat manager
│   ├── worker/                     # Scheduled & on-demand extraction engine
│   │   └── src/
│   │       ├── compliance/         # robots.txt cache, per-domain token bucket, block detector
│   │       ├── extractors/         # Amazon India & Flipkart Cheerio + Playwright parsers
│   │       ├── scheduler/          # Due-product poller with jitter & backoff
│   │       └── consumer/           # Idempotent scrape.requested consumer
│   ├── notifier/                   # Alert evaluator & Telegram/SMTP dispatcher
│   │   └── src/
│   │       ├── evaluator/          # below_price, percent_drop, back_in_stock + cooldown
│   │       ├── channels/           # Telegram Bot API client & Nodemailer SMTP transport
│   │       └── consumer/           # Transactional Kafka consumer + DLQ publisher
│   └── web/                        # React + Vite + TS + Tailwind + Motion + Recharts
│       └── src/
│           ├── api/                # Typed fetch client + EventSource SSE manager
│           ├── components/         # Watchlist cards, Recharts history chart, Modals, Logs
│           ├── hooks/              # usePriceStream, useProducts, useReducedMotion
│           └── utils/              # Client-side paise formatting (INR ₹)
└── .github/
    └── workflows/
        └── ci.yml                  # Lint, typecheck, test, build on Node 22 LTS & 24 LTS
```

---

## 3. Data Model (MySQL 8.4 LTS)

All tables use `ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`.

1. **`schema_migrations`**: `version VARCHAR(64) PK`, `applied_at TIMESTAMP(3)`.
2. **`products`**:
   - `id CHAR(36) PRIMARY KEY` (UUIDv7/v4)
   - `marketplace ENUM('amazon_in', 'flipkart') NOT NULL`
   - `external_id VARCHAR(64) NOT NULL` (Amazon ASIN or Flipkart FSN/PID)
   - `canonical_url VARCHAR(512) NOT NULL`
   - `title VARCHAR(512) NOT NULL`
   - `image_url VARCHAR(512) NULL`
   - `currency CHAR(3) NOT NULL DEFAULT 'INR'`
   - `current_price_paise BIGINT UNSIGNED NULL`
   - `mrp_paise BIGINT UNSIGNED NULL`
   - `availability ENUM('in_stock', 'out_of_stock', 'unknown') NOT NULL DEFAULT 'unknown'`
   - `last_status ENUM('pending', 'live', 'blocked', 'rate_limited', 'unavailable', 'error') NOT NULL DEFAULT 'pending'`
   - `last_status_reason VARCHAR(255) NULL`
   - `check_interval_seconds INT UNSIGNED NOT NULL DEFAULT 900`
   - `next_check_at DATETIME(3) NOT NULL`
   - `last_checked_at DATETIME(3) NULL`
   - `created_at DATETIME(3) NOT NULL`, `updated_at DATETIME(3) NOT NULL`
   - `UNIQUE KEY uq_marketplace_external (marketplace, external_id)`
   - `INDEX idx_next_check (next_check_at)`
3. **`price_snapshots`**:
   - `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY`
   - `product_id CHAR(36) NOT NULL` (FK -> `products.id` ON DELETE CASCADE)
   - `price_paise BIGINT UNSIGNED NULL`
   - `mrp_paise BIGINT UNSIGNED NULL`
   - `availability ENUM('in_stock', 'out_of_stock', 'unknown') NOT NULL`
   - `status ENUM('live', 'blocked', 'rate_limited', 'unavailable', 'error') NOT NULL`
   - `extraction_method ENUM('cheerio', 'playwright') NOT NULL`
   - `http_status SMALLINT UNSIGNED NULL`
   - `captured_at DATETIME(3) NOT NULL`
   - `INDEX idx_product_captured (product_id, captured_at)`
4. **`alerts`**:
   - `id CHAR(36) PRIMARY KEY`
   - `product_id CHAR(36) NOT NULL` (FK -> `products.id` ON DELETE CASCADE)
   - `rule_type ENUM('below_price', 'percent_drop', 'back_in_stock') NOT NULL`
   - `target_price_paise BIGINT UNSIGNED NULL`
   - `drop_bps INT UNSIGNED NULL`
   - `channel ENUM('telegram', 'email') NOT NULL`
   - `destination VARCHAR(320) NOT NULL`
   - `cooldown_minutes INT UNSIGNED NOT NULL DEFAULT 60`
   - `is_active BOOLEAN NOT NULL DEFAULT TRUE`
   - `last_triggered_at DATETIME(3) NULL`
   - `created_at DATETIME(3) NOT NULL`
   - `INDEX idx_product_active (product_id, is_active)`
5. **`processed_events`** (Kafka Consumer Idempotency):
   - `event_id CHAR(36) NOT NULL`
   - `consumer_group VARCHAR(64) NOT NULL`
   - `topic VARCHAR(128) NOT NULL`
   - `processed_at DATETIME(3) NOT NULL`
   - `PRIMARY KEY (event_id, consumer_group)`
6. **`notification_deliveries`** (Audit + Delivery Idempotency):
   - `id CHAR(36) PRIMARY KEY`
   - `alert_id CHAR(36) NOT NULL` (FK -> `alerts.id` ON DELETE CASCADE)
   - `event_id CHAR(36) NOT NULL`
   - `snapshot_id BIGINT UNSIGNED NOT NULL`
   - `channel ENUM('telegram', 'email') NOT NULL`
   - `status ENUM('pending', 'sent', 'failed') NOT NULL`
   - `provider_message_id VARCHAR(255) NULL`
   - `error_message VARCHAR(512) NULL`
   - `attempt_count INT UNSIGNED NOT NULL DEFAULT 1`
   - `created_at DATETIME(3) NOT NULL`, `sent_at DATETIME(3) NULL`
   - `UNIQUE KEY uq_alert_event (alert_id, event_id)`

---

## 4. Apache Kafka (KRaft Mode) Event Design

Running Apache Kafka in single-node KRaft mode (`KAFKA_PROCESS_ROLES=broker,controller`, zero ZooKeeper).

### Topics & Partition Keys
| Topic | Partitions | Key | Producer | Consumers | Purpose |
| --- | --- | --- | --- | --- | --- |
| `pricepulse.scrape.requested` | 3 | `productId` | `api` | `worker` | Immediate/manual price refresh requests |
| `pricepulse.price.updated` | 3 | `productId` | `worker` | `notifier`, `api-sse` | Emitted when a check produces a new snapshot or status transition |
| `pricepulse.alerts.dlq` | 1 | `eventId` | `worker`, `notifier` | Ops/Audit | Poison messages after bounded retries |

### Idempotency & Crash-Recovery Protocol
1. Every Kafka message carries a Zod-validated JSON envelope: `{ eventId, eventType, version: 1, occurredAt, correlationId, payload }`.
2. Consumers disable auto-commit (`autoCommit: false`).
3. Inside a MySQL transaction (`BEGIN`):
   - `INSERT IGNORE INTO processed_events (event_id, consumer_group, topic, processed_at) VALUES (?, ?, ?, NOW(3))`
   - If `affectedRows === 0`, the message was already processed -> `ROLLBACK`, commit Kafka offset, and return.
   - Otherwise execute domain writes (`notification_deliveries`, `alerts.last_triggered_at`, etc.) and `COMMIT`.
4. Commit Kafka offset **only after** MySQL `COMMIT` succeeds.
5. External side effects (Telegram/SMTP send) update `notification_deliveries` from `pending` to `sent` or `failed`; `UNIQUE (alert_id, event_id)` prevents double-sends on crash between network call and offset commit.

---

## 5. Permitted Extraction Pipeline (`apps/worker`)

1. **URL Validation & SSRF Defense:**
   - Only `https:` URLs matching `amazon.in`, `www.amazon.in`, `flipkart.com`, or `www.flipkart.com` are accepted.
   - Canonicalization extracts ASIN (`/dp/<ASIN>`) or Flipkart PID/slug, stripping tracking query params.
   - DNS resolution before outbound HTTP verifies the resolved IP is not loopback, link-local, or RFC1918 private space.
2. **Compliance & Rate Limiting:**
   - Per-domain token bucket (`amazon_in`, `flipkart`) enforces conservative request intervals + randomized jitter.
   - `robots.txt` is fetched, cached, and evaluated before accessing paths.
3. **Two-Tier Extraction:**
   - **Tier 1 (Cheerio):** Lightweight HTTPS fetch (`undici` / Node `fetch` with strict timeout & redirect check) + Cheerio DOM selectors for title, INR price, MRP, stock availability, and image.
   - **Tier 2 (Playwright):** Invoked only when Tier 1 returns valid non-blocked HTML whose price element requires client-side hydration. Uses headless Chromium with bounded timeout and strict resource cleanup.
4. **Anti-Bypass Guardrails (Rule 15 & 16):**
   - Immediate detection for HTTP `403`/`429`, Amazon CAPTCHA markers (`/errors/validateCaptcha`, `Type the characters you see`), Flipkart challenge/login walls.
   - On detection: abort immediately, record `last_status = 'blocked'` or `'rate_limited'` with reason, double next-check backoff, and emit status event to Kafka/SSE. Never solve CAPTCHAs or spoof protections.

---

## 6. Express 5 API & Server-Sent Events (`apps/api`)

- **Express 5 Native Async Routing:** All route handlers return promises directly into a centralized typed error middleware.
- **Endpoints (`/api/v1`):**
  - `GET /health` — Checks MySQL connectivity & Kafka producer/consumer readiness (`200` / `503`).
  - `GET /products` — List tracked products with current price (paise), MRP (paise), 24h delta, availability, and `last_status`.
  - `POST /products` — Zod-validated `{ url, checkIntervalSeconds? }`; canonicalizes URL, inserts product, and publishes `pricepulse.scrape.requested`.
  - `POST /products/:id/refresh` — Triggers rate-limited on-demand refresh via Kafka.
  - `DELETE /products/:id` — Removes product and cascades snapshots/alerts.
  - `GET /products/:id/history?range=24h|7d|30d|all` — Time-series snapshots + computed min/max/avg paise stats.
  - `GET /alerts` / `POST /alerts` / `PATCH /alerts/:id` / `DELETE /alerts/:id` — Manage price alert rules.
  - `GET /deliveries` — Notification audit trail (`sent` / `failed` / `pending`).
  - `POST /notifications/test` — Sends a real verification message to a configured Telegram chat ID or email address (never fakes success when unconfigured).
  - `GET /events/stream` — Server-Sent Events (`text/event-stream`) with 20s `:heartbeat` comments, `retry: 3000`, and real-time `price.updated` / `scrape.status` / `notification.sent` events pushed from the Kafka `api-sse` consumer.

---

## 7. Frontend Architecture (`apps/web`)

- **Stack:** React 19/18, Vite, strict TypeScript, Tailwind CSS, Motion (`motion/react`), Lucide React, Recharts.
- **Visual & UX System:**
  - Clean high-contrast financial telemetry aesthetic (dark slate & crisp light mode toggleable, tabular-nums for aligned INR figures, subtle Motion transitions respecting `prefers-reduced-motion`).
  - Honest status badges:
    - Emerald: **Verified Live** (`live`)
    - Amber: **Pending / Rate Limited** (`pending` / `rate_limited`)
    - Rose: **Blocked by Source / Error** (`blocked` / `error`) — clearly explaining why no live price could be retrieved.
  - **Views:**
    1. **Overview & Watchlist Grid:** KPI summary (tracked items, active alerts, recent triggers, SSE live indicator) + filterable product cards with sparklines and quick refresh/delete.
    2. **Product Price Intelligence Drawer/View:** Recharts `AreaChart` of historical INR prices with target-price `ReferenceLine`, min/max/current stats, extraction method provenance badge, and recent snapshot audit table.
    3. **Track Product & Create Alert Modals:** Live URL preview/validation (Amazon.in / Flipkart), target price input in `₹` converted cleanly to integer paise, percentage drop option, Telegram/Email channel selection.
    4. **Alerts & Delivery Audit Panel:** Active rules toggle, real delivery history table, and channel test verification.

---

## 8. Security & DevOps Summary

- **Runtime Compatibility:** `engines.node >= 22.0.0`; CI matrix runs lint, typecheck, unit/integration tests, and builds on both **Node.js 22 LTS** and **Node.js 24 LTS**.
- **Security Controls:** `helmet`, strict `CORS_ORIGIN`, `express-rate-limit`, Zod validation on every boundary, parameterized SQL, SSRF IP filtering, optional `ADMIN_API_TOKEN` header protection for mutating routes, non-root Docker runtime users.
- **Containerization (`compose.yaml`):**
  - `mysql` (`mysql:8.4`) with persistent volume & healthcheck
  - `kafka` (`apache/kafka:3.9` or `4.0` KRaft single-node) with healthcheck
  - `api`, `worker`, `notifier`, `web` (multi-stage Node 24 Alpine/Debian-slim for Playwright worker)
