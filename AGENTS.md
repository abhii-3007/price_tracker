# PricePulse Engineering Governance (`AGENTS.md`)

This document defines mandatory, permanent engineering, security, architectural, and workflow rules for **PricePulse** (E-Commerce Live Price Tracker and Notification System for Amazon India and Flipkart). Every contributor and AI agent working in this repository must follow these rules without exception.

---

## Permanent Rules

1. **Use strict TypeScript throughout the project.**
   - Enable `"strict": true`, `"noUncheckedIndexedAccess": true`, `"exactOptionalPropertyTypes": true`, and `"noImplicitOverride": true` across all TypeScript packages and apps. Avoid `any` and unsafe type assertions.
2. **Follow modular architecture and separation of concerns.**
   - Keep domain logic, extraction adapters, HTTP/SSE transport, persistence repositories, Kafka messaging, notification transports, and UI components cleanly separated.
3. **Do not overengineer simple functionality.**
   - Prefer clear, direct implementations over speculative abstractions or unnecessary design patterns.
4. **Use supported, compatible and maintained dependencies.**
   - Target Node.js 24 LTS with verified compatibility on Node.js 22 LTS. Verify package maintenance and compatibility before adding dependencies.
5. **Pin dependency versions through a committed lockfile.**
   - Commit the workspace lockfile (`package-lock.json`) and use deterministic installs (`npm ci`) in CI and Docker builds.
6. **Never hardcode credentials, secrets or production URLs.**
   - Load all secrets, API tokens, SMTP credentials, database passwords, and environment-specific URLs from validated environment variables. Provide `.env.example` with non-secret placeholders only.
7. **Validate every external input using Zod.**
   - Validate HTTP params/query/body, environment variables, Kafka event payloads, extracted marketplace data, and external API responses with Zod schemas.
8. **Use parameterized SQL queries.**
   - Use bound parameters (`?` placeholders via `mysql2/promise`) for all SQL statements. Never interpolate user or external input into SQL strings.
9. **Store monetary values as integer paise, never floating point.**
   - Represent all INR prices and MRP values as integer paise (`BIGINT UNSIGNED` in MySQL, `number`/`bigint` integer values in TypeScript, e.g., `₹1,499.00` = `149900`). Perform currency formatting at UI/notification boundaries only.
10. **Implement proper error handling and structured logging.**
    - Use structured JSON logging (`pino`) with correlation/request/event IDs, redacting secrets/PII. Handle errors explicitly; never swallow exceptions silently.
11. **Make Kafka consumers idempotent and crash-recoverable.**
    - Disable auto-commit (`autoCommit: false`), persist idempotency keys (`processed_events`) inside the same MySQL transaction as state mutations, commit Kafka offsets only after durable persistence succeeds, and route poison messages to a dead-letter topic after bounded retries.
12. **Write tests alongside every important feature.**
    - Add unit, integration, or component tests covering business rules, SQL repositories, Zod schemas, extraction parsers, idempotency, notification logic, and UI components alongside every feature.
13. **Do not leave placeholders, TODO implementations or fake buttons.**
    - Every committed feature, endpoint, and UI control must be genuinely wired or explicitly omitted until its phase.
14. **Never represent mock data as a genuine live price.**
    - Test fixtures must remain strictly inside test suites. Production UI and database records must explicitly reflect actual extraction provenance and status (`pending`, `live`, `blocked`, `rate_limited`, `error`).
15. **Respect provider terms, licensing, rate limits and access controls.**
    - Enforce per-domain rate limits, backoff, jitter, `robots.txt` compliance, and URL allowlisting (`amazon.in`, `flipkart.com` only, with SSRF protections).
16. **Never bypass CAPTCHA, authentication or anti-bot restrictions.**
    - If a target page presents a CAPTCHA, bot challenge, login wall, or HTTP 403/429 block, halt extraction immediately and record the status transparently (`blocked` or `rate_limited`). Never attempt to solve, evade, or spoof around protections.
17. **Make the frontend premium, responsive and accessible.**
    - Build clean, responsive layouts across desktop and mobile, ensure semantic HTML, keyboard navigation, ARIA attributes, sufficient color contrast, tabular numerals for prices, and `prefers-reduced-motion` support.
18. **Avoid unnecessary dependencies and duplicated logic.**
    - Share schemas, types, currency helpers, and logger utilities via `packages/shared`. Reject redundant libraries when native Node/Web/React/Tailwind capabilities suffice.
19. **Never disable security controls simply to make a test pass.**
    - Fix the underlying bug or configure valid test fixtures/certs rather than disabling validation, SSRF checks, parameterized queries, auth, or TLS/CORS guards.
20. **Do not claim functionality works unless it has been tested.**
    - Report only verified file paths, symbols, commands, and test/build outputs directly observed after the final edit.

---

## Repository & Phase Discipline

- **Inspect before modifying:** Always inspect existing files, schema, and tests before making changes.
- **Preserve working functionality:** Do not break or regress verified behavior from earlier phases.
- **Track progress:** Update `PROJECT_STATUS.md` at the end of every development phase.

### Mandatory Phase Completion Checklist

Before completing each development phase:

1. Review all created and modified files.
2. Run linting, type checking, tests, and applicable builds.
3. Fix all identified issues.
4. Document architectural decisions in `PROJECT_STATUS.md` (and `docs/ARCHITECTURE.md` when architecture changes).
5. Report all files created and modified.
6. Report tests passed, failed, or not executed (with exact scope).
7. Report remaining limitations and known issues.
8. Provide exact commands to run and verify the implementation.
