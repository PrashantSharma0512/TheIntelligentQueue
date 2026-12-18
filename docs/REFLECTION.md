# Reflection — The Intelligent Queue

1. **What was the hardest problem you encountered?**
   Balancing **appointment adherence**, **clinical urgency**, and **walk-in fairness** without creating starvation or opaque behavior. Making the score breakdown explicit (`Urgency + Adherence + Aging + Multi-Step`) solved both the math and the human trust problem.

2. **What did you intentionally leave out?**
   - Full authentication/RBAC (replaced with direct persona routes for fast evaluation).
   - SMS/WhatsApp patient notifications and HL7/FHIR lab integrations.
   - Historical shift-scheduling calendar editor.

3. **Where could your solution fail?**
   - **High-concurrency race conditions:** If two receptionists click "Call Next" on the same resource simultaneously without row-level locking (`SELECT ... FOR UPDATE`), two patients could be assigned to one room.
   - **Static average durations:** ETAs use `avgDurationMin` per test type rather than rolling historical percentiles per doctor/machine.

4. **What would you improve with another week?**
   - Add PostgreSQL `SELECT FOR UPDATE SKIP LOCKED` inside `assignNextForResource`.
   - Use rolling 7-day medians for test durations and doctor-specific consultation speeds.
   - Add SMS/QR-code mobile status links for patients so they don't have to watch the lobby TV.

5. **How would your approach change for 5,000 patients/day across multiple locations?**
   - Partition queues and WebSocket rooms by `locationId` (tenant/branch isolation).
   - Move ETA recalculation from request-time to an event-driven worker queue (e.g., BullMQ/Redis) so high check-in volume never blocks API responses.
   - Add read replicas for manager analytics and cross-location load balancing (suggesting nearby branches with shorter wait times).

6. **How AI Tools Were Used:**
   - Used AI-assisted engineering to scaffold the modular monolith boilerplate, Prisma schema, Next.js UI components, and Vitest test suite, while reviewing and owning all scheduling formulas, dependency rules, and architectural trade-offs.

