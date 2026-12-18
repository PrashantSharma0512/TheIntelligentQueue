# The Intelligent Queue

A production-grade, modular full-stack application for managing daily diagnostic centre operations (~500 patients/day, 12 doctors, 8 diagnostic stations, 10 test types) while keeping patient wait times **fair, transparent, and predictable**.

## Tech Stack
- **Frontend:** Next.js 15 (App Router), TypeScript, Tailwind CSS
- **Backend:** Node.js, Express, TypeScript (Modular Monolith), Zod, WebSockets (`ws`)
- **Database:** PostgreSQL 16 + Prisma ORM
- **Testing:** Vitest

## Quick Start (Local Setup)

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Start PostgreSQL via Docker:**
   ```bash
   npm run db:up
   ```

3. **Push schema & seed realistic sample data:**
   ```bash
   npm run db:generate
   npm run db:push
   npm run db:seed
   ```

4. **Run both Backend (`:4000`) and Frontend (`:3000`):**
   ```bash
   npm run dev
   ```

5. **Run unit tests (Queue & Fairness Engine):**
   ```bash
   npm test
   ```

## Views
- **Overview (`/`):** Live operational snapshot, WebSocket status, and recent event feed.
- **Reception Ops (`/reception`):** Check-in (single or multi-step with dependencies), prioritized queue with score breakdown, room assignment, manual overrides, and resource status controls.
- **Waiting Board (`/board`):** Patient-facing display with `Now Serving`, `Up Next` ETAs, and multi-step journey tracker.
- **Manager Analytics (`/manager`):** Bottleneck detection, queue depth vs. available/busy/down capacity.
- **Scenario Simulator Bar:** One-click simulation for *Urgent Patient*, *Morning Rush (+8)*, *Doctor 45m Late*, *Ultrasound Down (60m)*, *Late Arrival (45m)*, and *Reset Demo*.

## Documentation
- [Architecture & DB Design](.agent/ARCHITECTURE.md)
- [Project Structure](.agent/PROJECT_STRUCTURE.md)
- [Solution Design](docs/SOLUTION_DESIGN.md)
- [Reflection](docs/REFLECTION.md)

