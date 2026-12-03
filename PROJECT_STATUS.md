# PricePulse Project Status

**Project:** PricePulse — Live E-Commerce Price Tracker & Notification System (Amazon India & Flipkart)  
**Last Updated:** 2026-12-03  
**Current Phase:** Phases 0–6 Implemented (Code, Tests, UI, Docker Compose & CI Complete; Live Runtime Execution Pending Docker Environment)

---

## Phase Progress Overview

| Phase   | Scope                                                                                                                                                                 | Status                       | Verification Summary                                                                                                 |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Phase 0 | Governance (`AGENTS.md`), Status Tracker (`PROJECT_STATUS.md`), Architecture Plan (`docs/ARCHITECTURE.md`)                                                            | **Completed**                | Documentation & governance files created and reviewed.                                                               |
| Phase 1 | TypeScript npm workspaces monorepo, `packages/{shared,contracts,database,kafka}`, `apps/*`, Docker/CI/test infrastructure                                             | **Completed**                | Verified `lint`, `typecheck`, `build`, `test`, `test:integration`, `test:e2e`.                                       |
| Phase 2 | Alert & Delivery repositories, REST CRUD (`/alerts`, `/deliveries`, `/products/:id/refresh`, `/notifications/test`), SSE Hub & Kafka SSE Bridge                       | **Completed**                | Verified via TypeScript strict build, ESLint, and Express 5 integration checks.                                      |
| Phase 3 | `robots.txt` compliance checker, Playwright headless fallback extractor, and `alert.triggered` event emission                                                         | **Completed**                | Unit tested `parseRobotsTxt`, `isPathAllowedByRules`, Cheerio fixtures, and CAPTCHA/block guards.                    |
| Phase 4 | Idempotent notification evaluation (`below_price`, `percent_drop`, `back_in_stock`), Telegram/SMTP transports, and live test verification                             | **Completed**                | Unit tested rule evaluation & cooldowns; integration tested auth/validation on `/notifications/test`.                |
| Phase 5 | React + Vite + Tailwind + Motion + Recharts frontend (`DashboardPage`, `ProductDetailDrawer`, `PriceHistoryChart`, `AlertsPanel`, `usePriceStream`, `Operator Token`) | **Completed**                | Verified `apps/web` strict TypeScript check, Vite production bundle, and frontend utility tests.                     |
| Phase 6 | Full `docker-compose.yml` (`apps` profile), multi-stage Dockerfiles, Nginx reverse proxy, and GitHub Actions CI (`22.x` & `24.x`)                                     | **Completed (Static/Build)** | Local build/lint/test suite verified; live Docker Compose & MySQL/Kafka container smoke run pending outside sandbox. |

---

## Architectural Decisions Log

| ID      | Date       | Decision                                                                                                                                                                                                  | Rationale                                                                                                                                                                                                       |
| ------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ADR-001 | 2026-12-03 | Use npm workspaces (`package-lock.json`) for monorepo management                                                                                                                                          | Built into Node.js 24 LTS (`npm 11.4.2`) and Node.js 22 LTS Docker images without extra package-manager bootstrap steps, ensuring deterministic `npm ci` builds across local Windows, Linux containers, and CI. |
| ADR-002 | 2026-12-03 | Store all monetary values as integer paise (`BIGINT UNSIGNED`)                                                                                                                                            | Eliminates IEEE-754 floating-point rounding drift in price comparisons, percentage-drop calculations (stored in integer basis points `bps`), and chart aggregations.                                            |
| ADR-003 | 2026-12-03 | Decouple runtime into 7 apps (`web`, `api`, `fetch-worker`, `persistence-worker`, `notification-worker`, `scheduler`, `outbox-relay`) and 4 acyclic packages (`shared`, `contracts`, `database`, `kafka`) | Isolates untrusted HTML extraction from DB persistence and notification delivery, eliminates circular dependencies, and lets every service start and scale independently.                                       |
| ADR-004 | 2026-12-03 | Transactional Outbox + Kafka idempotency via `outbox_events` and `processed_events` with manual offset commits                                                                                            | Ensures DB mutations and event publication never diverge and at-least-once Kafka delivery never creates duplicate snapshots or duplicate alerts.                                                                |
| ADR-005 | 2026-12-03 | Strict extraction compliance & transparent status reporting                                                                                                                                               | Enforces HTTPS domain allowlists (`amazon.in`, `flipkart.com`), SSRF IP filtering, `robots.txt` directives, per-domain rate limits, and immediate halt on CAPTCHA or HTTP 403/429 without bypass.               |
| ADR-006 | 2026-12-03 | Select `@platformatic/kafka` (pure JS/TS) over `kafkajs` or native C++ clients                                                                                                                            | Actively maintained with native Node 22.22+ and Node 24.6+ support, built-in TypeScript types, idempotent producer, and manual offset commit support without native binary build issues.                        |
| ADR-007 | 2026-12-03 | Pin `typescript@^5.9.3` across workspaces                                                                                                                                                                 | Ensures full compatibility with `typescript-eslint@8.74.0` (`>=4.8.4 <6.1.0`), `vite@8.4.1`, and `vitest@5.1.2` while enabling all strict TypeScript compiler flags.                                            |
| ADR-008 | 2026-12-03 | Keep `mysql`/`kafka` as default `docker-compose.yml` services and gate full app containers under `profiles: ['apps']`                                                                                     | Lets `npm run infra:up` spin up local dependencies cleanly for `npm run dev` while `docker compose --profile apps up --build` boots the full containerized stack.                                               |

---

## Verified Functionality

- **Monorepo & Tooling:** Strict TypeScript (`tsc -b tsconfig.build.json`), ESLint flat config, Prettier formatting, and Vite production bundling (`apps/web`).
- **Shared & Contracts:** Integer paise math, basis-point drop calculations, URL canonicalizer & SSRF IP/DNS guards, Pino secret/PII redaction, Zod input/event schemas.
- **Database & Kafka:** Parameterized SQL repositories (`ProductRepository`, `AlertRepository`, `DeliveryRepository`, `OutboxRepository`, `IdempotencyRepository`), migration `001_initial_schema.sql`, idempotent producer, and manual-commit consumer with DLQ routing.
- **API & Workers:** Express 5 REST + SSE endpoints (`/health/live`, `/health/ready`, `/products`, `/products/:id/history`, `/products/:id/refresh`, `/alerts`, `/deliveries`, `/notifications/test`, `/events/stream`), `robots.txt` checker, Cheerio + Playwright extractors, block/CAPTCHA detector, transactional outbox relay, scheduler, and Telegram/SMTP notification worker.
- **Frontend:** Responsive dark-telemetry UI with Watchlist KPI summary, marketplace filter, Product Telemetry Drawer with Recharts INR area chart & target reference line, SSE live status indicator, Alert Rule management, Delivery Audit Log, and Channel Test Verification.

---

## Known Issues & Remaining Limitations

- **Live Docker/MySQL/Kafka runtime not executed in this environment:** `npm run infra:up`, `npm run db:migrate`, and live MySQL/Kafka/Playwright end-to-end flows have not been executed against running Docker containers in this sandbox (`docker compose` is blocked by sandbox permissions on `C:\Users\abhia\.docker\config.json`).
- **Node.js 22 LTS execution not run locally:** Local environment runs Node.js `v24.19.0`; Node 22.x compatibility is configured in `.github/workflows/ci.yml` and runs in GitHub Actions upon push.
- **Playwright Chromium binary:** The `playwright` dependency is pinned in `apps/fetch-worker`; containers or hosts intending to use Tier 2 JS-rendered fallback must run `npx playwright install chromium` (otherwise `fetch-worker` safely logs and falls back to Tier 1 static HTML status).
