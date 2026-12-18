# Engineering Rules — The Intelligent Queue

## 1. Strict Prohibition on Hardcoded Data (Frontend & Backend)
- **Zero Hardcoded Operational Data:** Neither the frontend (`apps/web`) nor the backend (`apps/api`) may hardcode patient lists, doctor names/codes, diagnostic station names/codes, test types, queue items, or operational metrics.
- **Database & API as Single Source of Truth:**
  - All backend services (`modules/*`) MUST read and mutate operational entities exclusively via **PostgreSQL / Prisma** (`prisma.visit`, `prisma.visitStep`, `prisma.resource`, `prisma.testType`, `prisma.queueEvent`).
  - All frontend views (`app/*`, `features/*`) MUST fetch live data from the **Backend REST API** (`apps/web/src/shared/api/client.ts`) and receive updates via **WebSockets** (`useRealtimeQueue`).
- **Disruptions & Simulations:** Scenario triggers (`disruptions.service.ts`) must query available resources and test types dynamically from PostgreSQL rather than referencing hardcoded codes (e.g. no hardcoded `DR-01` or `ST-US-1`).
- **Database Seeding Only:** Fictional sample data belongs exclusively in the CLI seed script (`apps/api/src/shared/db/seed.ts`), never inside runtime API handlers or UI components.

## 2. Architecture & Code Quality
- **Modular Monolith (`apps/api/src/modules/*`):** Keep domain modules (`visits`, `queue`, `resources`, `disruptions`, `analytics`) decoupled, with pure scoring/scheduling logic in `queue.engine.ts` covered by Vitest unit tests.
- **Responsive UI (`apps/web`):** All pages and components must remain responsive across mobile, tablet, and desktop without horizontal overflow.

## 3. Pre-Push Security & Secret-Leak Audit
- **No Committed Secrets or Credential Defaults:** Never commit `.env` files, API keys, tokens, or hardcoded/default database passwords in source code (`env.ts`), `.env.example` (use `<PLACEHOLDER>` syntax), or `docker-compose.yml` (use `${VAR:?error}` interpolation).
- **Mandatory Pre-Push Security Check:** Before every `git push`, scan all staged/tracked files for credential-like strings, unignored `.env` files, and security issues (validation, rate limiting, headers), and fix any findings before pushing.

