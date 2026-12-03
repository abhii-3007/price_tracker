# PricePulse

**PricePulse** is an event-driven e-commerce live price tracker and notification system for **Amazon India** (`amazon.in`) and **Flipkart** (`flipkart.com`), storing all monetary values in integer paise (`INR`) and streaming price checks through Apache Kafka (KRaft mode) and MySQL 8.4 LTS.

## Prerequisites

- **Node.js 24 LTS** (verified compatible with **Node.js 22.22+ LTS**)
- **npm 10+**
- **Docker** & **Docker Compose** (for MySQL 8.4 LTS and Apache Kafka in KRaft mode)

## Fresh Clone Setup

```bash
npm ci
cp .env.example .env
# Edit .env with your local MySQL password and optional Telegram/SMTP credentials
npm run build
```

## Infrastructure & Database

```bash
npm run infra:up
npm run db:migrate
```

Stop local infrastructure:

```bash
npm run infra:down
```

## Running Services

Run all workspaces concurrently with hot reload:

```bash
npm run dev
```

Or run each service independently:

```bash
npm run dev --workspace=@pricepulse/api
npm run dev --workspace=@pricepulse/fetch-worker
npm run dev --workspace=@pricepulse/persistence-worker
npm run dev --workspace=@pricepulse/notification-worker
npm run dev --workspace=@pricepulse/scheduler
npm run dev --workspace=@pricepulse/outbox-relay
npm run dev --workspace=@pricepulse/web
```

## Verification Commands

```bash
npm run lint
npm run typecheck
npm run test
npm run test:integration
npm run test:e2e
npm run build
```
