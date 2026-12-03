# PricePulse Project Status

**Project:** PricePulse — Live E-Commerce Price Tracker & Notification System (Amazon India & Flipkart)  
**Last Updated:** 2026-12-03  
**Current Phase:** Phase 0 — Architecture Plan & Governance Complete (Awaiting Phase 1 Execution)

---

## Phase Progress Overview

| Phase | Scope | Status | Verification Summary |
| --- | --- | --- | --- |
| Phase 0 | Governance (`AGENTS.md`), Status Tracker (`PROJECT_STATUS.md`), Architecture Plan (`docs/ARCHITECTURE.md`) | **Completed** | Documentation & governance files created and reviewed; no code/manifests exist yet (lint/typecheck/tests/builds N/A). |
| Phase 1 | Monorepo Foundation, Shared Domain (`packages/shared`), MySQL 8.4 Schema & Migrations | Pending | — |
| Phase 2 | Kafka KRaft Backbone, Express 5 REST API & SSE Stream (`apps/api`) | Pending | — |
| Phase 3 | Permitted Extraction Worker — Cheerio & Playwright (`apps/worker`) | Pending | — |
| Phase 4 | Idempotent Notification Engine — Telegram & SMTP (`apps/notifier`) | Pending | — |
| Phase 5 | Frontend Application — React, Vite, Tailwind, Motion, Recharts (`apps/web`) | Pending | — |
| Phase 6 | Docker/Compose Stack, GitHub Actions CI (Node 22 & 24), Security & E2E Smoke Verification | Pending | — |

---

## Architectural Decisions Log

| ID | Date | Decision | Rationale |
| --- | --- | --- | --- |
| ADR-001 | 2026-12-03 | Use npm workspaces (`package-lock.json`) for monorepo management | Built into Node.js 24 LTS (`npm 11.4.2`) and Node.js 22 LTS Docker images without extra package-manager bootstrap steps, ensuring deterministic `npm ci` builds across local Windows, Linux containers, and CI. |
| ADR-002 | 2026-12-03 | Store all monetary values as integer paise (`BIGINT UNSIGNED`) | Eliminates IEEE-754 floating-point rounding drift in price comparisons, percentage-drop calculations (stored in integer basis points `bps`), and chart aggregations. |
| ADR-003 | 2026-12-03 | Separate runtime into `api`, `worker`, `notifier`, and `web` apps sharing `packages/shared` | Isolates untrusted HTML/Playwright extraction from the API and notification delivery paths, scales SSE fan-out independently, and enforces strict Zod schema boundaries across Kafka and HTTP. |
| ADR-004 | 2026-12-03 | Transactional Kafka idempotency via `processed_events` table + manual offset commits | Ensures crash recovery and at-least-once Kafka delivery never produce duplicate price snapshots or duplicate Telegram/email alerts. |
| ADR-005 | 2026-12-03 | Strict extraction compliance & transparent status reporting | Respects `robots.txt`, per-domain rate limits, and domain allowlists (`amazon.in`, `flipkart.com`); halts immediately on CAPTCHA, login walls, or HTTP 403/429 and surfaces `blocked`/`rate_limited` status rather than fabricating or bypassing. |

---

## Environment Observations (Inspected 2026-12-03)

- Workspace root `d:\Abhi\Codes\price_tracker` started empty (no prior code or Git history).
- Local tooling verified:
  - Node.js `v24.19.0`
  - npm `11.4.2`
  - pnpm `10.34.9`
  - Docker `29.8.0` (`docker compose` plugin check failed under sandboxed Docker config access to `C:\Users\abhia\.docker\config.json`).
  - Git `2.52.0.windows.1`

---

## Verified Functionality

- **Phase 0:**
  - `AGENTS.md` created with all 20 permanent rules and mandatory phase completion checklist.
  - `docs/ARCHITECTURE.md` created with full system design, MySQL 8.4 schema, Kafka KRaft topology, SSE protocol, security controls, UI/UX plan, and phased roadmap.
  - `PROJECT_STATUS.md` initialized.

---

## Known Issues & Remaining Limitations

- **No application code yet:** Phase 0 only establishes governance and architecture. TypeScript compilation, ESLint, Vitest/node tests, Vite build, MySQL, Kafka KRaft, and Docker Compose execution remain unverified until Phases 1–6.
- **Docker Compose CLI in sandbox:** `docker compose version` returned an error in the current sandbox (`Access is denied` reading user `.docker/config.json` and missing compose command in that context); Docker Compose validation in Phase 1/6 will require verifying Docker Desktop / `docker compose` access outside restricted config paths.
- **Open design choices for Phase 1 confirmation:**
  1. Single-workspace operator mode with optional `API_AUTH_TOKEN` on mutating/admin routes vs. full multi-user authentication.
  2. Maintained Node.js Kafka client selection (`@confluentinc/kafka-javascript`, `@platformatic/kafka`, or `kafkajs`) verified for Node 22 & 24 compatibility during Phase 1 dependency audit.
