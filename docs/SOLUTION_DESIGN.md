# Solution Design — The Intelligent Queue

## 1. Problem Understanding
The diagnostic centre's core pain is not just "long queues"—it is **unpredictability, unfairness, and invisible bottlenecks**:
- **Patients** lack visibility into wait times and multi-test sequencing.
- **Receptionists** manually reshuffle schedules whenever urgent cases, delays, or equipment failures occur.
- **Doctors & Stations** suffer uneven load because patients aren't dynamically routed to idle compatible resources.
- **Managers** lack real-time visibility into why queues grow despite idle capacity elsewhere.

## 2. What Was Prioritized (MVP)
1. **Pure, Deterministic Queue & Fairness Engine (`queue.engine.ts`):** Balances urgent cases, appointment adherence, anti-starvation aging for walk-ins, and multi-step dependencies.
2. **Dynamic ETA Calculation:** Accounts for busy rooms, delayed doctors, and down equipment.
3. **Multi-Persona Views:** Reception Ops (`/reception`), Patient Waiting Board (`/board`), and Manager Bottleneck View (`/manager`) synced over WebSockets.
4. **Live Scenario Simulator:** Lets reviewers trigger real-world disruptions with one click.

## 3. Key Assumptions
- **Clinical Urgency:** Always determined and flagged by authorised clinical staff—never inferred by software.
- **Appointment Window:** On-time is `[-20 min late, +30 min early]`. Very early arrivals (`>30 min`) wait for their window unless capacity is idle; very late arrivals (`>20 min`) forfeit their appointment priority boost.
- **No-Show Grace:** Patients who miss a call are placed on hold (`NO_SHOW`/`SKIPPED`) and can return with their original wait credit preserved.
- **Fictional Data Only:** All patient names and tokens are fictional.

## 4. Core Business Logic
$$\text{Priority Score} = W_{\text{urgency}} + W_{\text{appointment}} + (\text{WaitMinutes} \times 1.5) + W_{\text{multiStepBonus}} + W_{\text{manualOverride}}$$
- `URGENT` = `+120` (staff-verified)
- `ON_TIME_APPT` = `+40`, `EARLY_APPT` = `-30`, `LATE_APPT` = `0`, `WALK_IN` = `0`
- **Anti-Starvation Aging:** `+1.5` points per minute waited, ensuring a 45–60 min walk-in naturally overtakes fresh routine arrivals.
- **Dependency Graph:** Dependent steps (e.g., Specialist Consultation after Blood + Ultrasound) remain `BLOCKED` until all prerequisite steps are `COMPLETED`.

## 5. Alternatives Considered & Trade-offs
- **Global Optimization (MILP/Constraint Solver) vs. Deterministic Scoring:** A deterministic scoring + earliest-free-resource heuristic is sub-millisecond, transparent to explain to staff/patients, and easy to override manually, whereas a black-box solver is harder to debug and explain.
- **Modular Monolith vs. Microservices:** Chose a Modular Monolith (`apps/api/src/modules/*`) for atomic PostgreSQL transactions, fast local setup, and zero distributed-systems overhead within an 8-hour window.

