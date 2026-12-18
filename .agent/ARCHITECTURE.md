# Architecture — The Intelligent Queue

## 1. High-Level System Architecture

This project uses a **Modular Monolith** backend paired with a **Feature-Modular Next.js** frontend, backed by **PostgreSQL (Prisma ORM)** and **real-time push updates (WebSockets / SSE)**.

```mermaid
flowchart LR
    subgraph Client["Next.js Frontend (apps/web)"]
        R["/reception — Ops Console"]
        B["/board — Live Waiting Board"]
        M["/manager — Bottleneck View"]
        S["/simulator — Disruption Controls"]
    end

    subgraph Server["Express Modular Monolith (apps/api)"]
        API["REST API + Zod Validation"]
        RT["Realtime Broadcaster (WS / SSE)"]
        subgraph Modules["Domain Modules"]
            V["visits"]
            Q["queue (+ pure queue.engine.ts)"]
            RES["resources (Doctors & Stations)"]
            D["disruptions"]
            A["analytics"]
        end
    end

    DB[("PostgreSQL + Prisma")]

    R & M & S -->|"HTTP / JSON"| API
    Client <-->|"Live Queue & ETA Events"| RT
    API --> Modules
    Modules --> RT
    Modules --> DB
```

### Key Architectural Decisions
- **Why Modular Monolith over Microservices?** Zero network overhead, atomic DB transactions for patient-to-station assignment, fast local setup, and clear domain boundaries within an 8-hour build window.
- **Why Separate Express Backend over Next.js API Routes?** A persistent Node.js process cleanly hosts WebSockets/SSE, background ETA recalculation, and decoupled domain unit tests.
- **Pure Queue Engine (`queue.engine.ts`):** All priority scoring, anti-starvation aging, dependency checks, and ETA math live in pure TypeScript functions with zero DB/HTTP imports so they can be thoroughly unit-tested with Vitest.

---

## 2. Database Design (PostgreSQL + Prisma)

```mermaid
erDiagram
    TEST_TYPE ||--o{ VISIT_STEP : "defines"
    TEST_TYPE ||--o{ RESOURCE : "performed_at"
    VISIT ||--|{ VISIT_STEP : "contains"
    RESOURCE ||--o{ VISIT_STEP : "assigned_to"
    VISIT ||--o{ QUEUE_EVENT : "logs"

    VISIT {
        string id PK
        string tokenNumber "e.g. A-104"
        string patientName "Fictional only"
        enum visitType "APPOINTMENT | WALK_IN"
        enum urgency "ROUTINE | URGENT"
        enum status "WAITING | IN_PROGRESS | COMPLETED | NO_SHOW | CANCELLED"
        datetime scheduledAt "Nullable for walk-ins"
        datetime arrivedAt
        datetime completedAt
    }

    TEST_TYPE {
        string id PK
        string code "BLOOD | US | XRAY | CONSULT"
        string name
        int avgDurationMin
        enum resourceKind "DOCTOR | STATION"
    }

    VISIT_STEP {
        string id PK
        string visitId FK
        string testTypeId FK
        string dependsOnStepIds "JSON/array of prerequisite step IDs"
        string assignedResourceId FK
        enum status "BLOCKED | READY | IN_PROGRESS | COMPLETED | SKIPPED"
        int estimatedWaitMin
        datetime readyAt "When dependencies cleared / arrived"
        datetime startedAt
        datetime completedAt
    }

    RESOURCE {
        string id PK
        string name "Dr. Rao / Ultrasound-1"
        enum kind "DOCTOR | STATION"
        string supportedTestCodes "e.g. [US]"
        enum status "AVAILABLE | BUSY | DELAYED | DOWN"
        datetime unavailableUntil "For delays or equipment failure"
        string currentStepId
    }

    QUEUE_EVENT {
        string id PK
        string visitId FK
        string eventType "CHECK_IN | URGENT_FLAG | DELAY | EQUIPMENT_DOWN | OVERRIDE"
        string payload "JSON details"
        datetime createdAt
    }
```

---

## 3. Core Queue & Fairness Engine Rules

### A. Multi-Step Dependency Resolution
- A `Visit` can have 1 or more `VisitStep`s (e.g., `Blood Test` + `Ultrasound` → `Consultation`).
- Steps with unmet prerequisites stay `BLOCKED`.
- As soon as all prerequisite steps are `COMPLETED`, the dependent step transitions to `READY` and `readyAt` is stamped, entering the active queue.

### B. Priority & Anti-Starvation Scoring
Every `READY` step is ranked dynamically by a transparent **Priority Score** (higher = called sooner):

$$\text{Score} = W_{\text{urgency}} + W_{\text{appointment}} + (\text{WaitMinutes} \times R_{\text{aging}}) + W_{\text{multiStepBonus}}$$

1. **Staff-Marked Urgency (`W_urgency`):** Clinical staff can mark a visit `URGENT` (never auto-diagnosed). Gets highest base weight, while still bounded so routine patients aren't starved indefinitely.
2. **Appointment Adherence (`W_appointment`):**
   - **On-time appointment** (±15 min of `scheduledAt`): Receives appointment priority boost.
   - **Early arrival** (>30 min early): Checked in, waits until their slot window opens (or fills idle capacity if no one else is waiting).
   - **Late arrival** (>20 min late): Loses appointment boost and is treated as a walk-in to stay fair to on-time patients.
3. **Anti-Starvation Aging (`WaitMinutes × R_aging`):** Every minute a `READY` patient waits increases their score linearly. After a fairness threshold (e.g., 45–60 min), a walk-in naturally overtakes newer routine arrivals.
4. **Multi-Step Flow Bonus (`W_multiStepBonus`):** Slight tie-breaker for patients with downstream steps remaining so they don't get stuck at the centre all day.

### C. Disruption & Edge-Case Handling
| Scenario | System Behavior | Human Control |
| :--- | :--- | :--- |
| **Doctor Delayed (45m)** | Marks doctor `DELAYED`, shifts affected ETAs, auto-routes compatible consultations to idle doctors if available. | Receptionist can manually reassign or notify patients. |
| **Equipment Failure (60m)** | Marks station `DOWN` with `unavailableUntil`, recalculates queue ETAs, shifts load to backup station if one exists. | Staff can mark station back `AVAILABLE` early. |
| **No-Show / Missed Call** | Marks step `SKIPPED` / `HOLD` after grace period; if patient returns within 15 min, re-enters `READY` with original wait credit preserved. | Receptionist clicks "Mark Returned" or "No-Show". |
| **Procedure Runs Long** | Updates `estimatedWaitMin` dynamically using elapsed time vs. `avgDurationMin`. | Doctor/Technician clicks "Complete Step" when done. |

---

## 4. Real-Time & Bottleneck Detection
- Every state change (`check-in`, `complete`, `delay`, `equipment down`, `override`) triggers:
  1. Re-scoring of affected `READY` steps & ETA recalculation.
  2. Broadcast via WebSocket/SSE to `/reception`, `/board`, and `/manager`.
- **Bottleneck Analytics (`/manager`):** Computes per-test-type average wait time, queue depth, and resource utilization (`busyTime / availableTime`) to highlight why queues grow even when other rooms sit idle.

