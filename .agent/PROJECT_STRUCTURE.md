# Project Structure — The Intelligent Queue

## 1. Monorepo Layout

```text
intelene/
├── .agent/
│   ├── ARCHITECTURE.md           # System, DB, and queue engine design
│   └── PROJECT_STRUCTURE.md      # Folder layout, modules, and API map
├── docker-compose.yml            # Local PostgreSQL instance
├── package.json                  # Root scripts (dev, build, test, seed)
├── README.md                     # Quick-start instructions for reviewers
├── docs/
│   ├── SOLUTION_DESIGN.md        # Problem understanding, trade-offs, assumptions
│   └── REFLECTION.md             # Answers to the 5 reflection questions + AI usage
└── apps/
    ├── api/                      # Express + TypeScript + Prisma + Vitest
    │   ├── package.json
    │   ├── tsconfig.json
    │   ├── prisma/
    │   │   ├── schema.prisma     # PostgreSQL schema
    │   │   └── seed.ts           # Fictional 500-patient/day sample & scenarios
    │   └── src/
    │       ├── app.ts            # Express app setup & module router mounting
    │       ├── server.ts         # HTTP + WebSocket/SSE server entry point
    │       ├── shared/
    │       │   ├── db/
    │       │   │   └── prisma.ts
    │       │   ├── realtime/
    │       │   │   └── broadcaster.ts
    │       │   └── middleware/
    │       │       ├── errorHandler.ts
    │       │       └── validate.ts
    │       └── modules/
    │           ├── visits/
    │           │   ├── visits.routes.ts
    │           │   ├── visits.service.ts
    │           │   └── visits.schema.ts
    │           ├── queue/
    │           │   ├── queue.engine.ts    # Pure scheduling, fairness & ETA logic
    │           │   ├── queue.engine.test.ts
    │           │   ├── queue.service.ts
    │           │   └── queue.routes.ts
    │           ├── resources/
    │           │   ├── resources.routes.ts
    │           │   └── resources.service.ts
    │           ├── disruptions/
    │           │   ├── disruptions.routes.ts
    │           │   └── disruptions.service.ts
    │           └── analytics/
    │               ├── analytics.routes.ts
    │               └── analytics.service.ts
    └── web/                      # Next.js (App Router) + TypeScript + Tailwind CSS
        ├── package.json
        ├── tsconfig.json
        └── src/
            ├── app/
            │   ├── layout.tsx    # Top nav + Role Switcher + Live Connection badge
            │   ├── page.tsx      # Overview / Quick links
            │   ├── reception/
            │   │   └── page.tsx  # Reception & Ops Console
            │   ├── board/
            │   │   └── page.tsx  # Patient Waiting Room Status Board
            │   └── manager/
            │       └── page.tsx  # Bottleneck & Utilization Dashboard
            ├── features/
            │   ├── reception/    # Check-in modal, manual override, call-next
            │   ├── board/        # Token cards, ETA badges, multi-step tracker
            │   ├── manager/      # Bottleneck alerts, wait-time & utilization cards
            │   └── simulator/    # Disruption trigger drawer/bar
            └── shared/
                ├── api/          # Typed fetch client + useRealtimeQueue hook
                └── ui/           # Reusable badges, tables, cards
```

---

## 2. Backend Module Responsibilities & API Map

| Module | Responsibility | Key Endpoints |
| :--- | :--- | :--- |
| **`visits`** | Patient check-in (appointment & walk-in), multi-step visit creation, no-show/return handling | `POST /api/visits`, `GET /api/visits`, `PATCH /api/visits/:id/status` |
| **`queue`** | Pure scoring/fairness engine, next-patient assignment, manual priority overrides, step completion | `GET /api/queue`, `POST /api/queue/assign-next`, `POST /api/queue/steps/:stepId/complete`, `PATCH /api/queue/visits/:id/override` |
| **`resources`** | Doctors & diagnostic stations state (`AVAILABLE`, `BUSY`, `DELAYED`, `DOWN`) | `GET /api/resources`, `PATCH /api/resources/:id/status` |
| **`disruptions`** | One-click operational scenario triggers for demo & testing | `POST /api/disruptions/simulate` (urgent arrival, doctor delay, machine down, rush) |
| **`analytics`** | Live bottleneck detection, average wait by test type, idle vs. overloaded resource metrics | `GET /api/analytics/summary` |

---

## 3. Frontend Routes & User Personas

- **`/reception` (Receptionist / Ops Staff):**
  - Check in scheduled or walk-in patients (single or multi-test).
  - Mark staff-verified `URGENT` cases or handle late/early arrivals.
  - Call next patient to an available station/doctor or manually override queue order.
  - Trigger live scenarios via the **Simulator Bar** (e.g., *Machine Failure*, *Doctor 45m Late*, *15-Patient Rush*).
- **`/board` (Waiting Room Display / Patient View):**
  - Shows `Now Serving` tokens per room/station, `Up Next` list, and transparent `Est. Wait` times.
  - Displays multi-step progress (e.g., *Step 1/3 Blood Test Done → Proceed to Ultrasound*).
- **`/manager` (Centre Manager View):**
  - Highlights active bottlenecks (e.g., *Ultrasound queue: 14 waiting, avg 52m — 1 station DOWN*).
  - Compares doctor/station utilization so idle capacity is immediately visible.

