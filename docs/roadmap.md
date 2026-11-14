# Development roadmap

Each stage ends with a file inventory, database migration review, automated checks, and a manual acceptance walkthrough. Stage 1 is the current deliverable; subsequent stages are planned, not represented as complete.

| Stage | Deliverable | Acceptance gate |
|---|---|---|
| 1 | Architecture, full relational foundation, initial SQL migration, repeatable fictional seed | Prisma validation, fresh MySQL migration, seed twice, relational integration tests |
| 2 | Auth, role dashboards contracts, ownership and airport scopes, user management, audit | Login/refresh/logout, brute-force limits, denied permission and cross-tenant tests |
| 3 | Infrastructure and fleet APIs and management UI | Validated CRUD, restricted deletes, availability and compatibility rules |
| 4 | Schedules, recurrence, conflict detection, explainable recommendations | Overlap and buffer tests, maintenance rejection, concurrent reservation race, no silent overwrite |
| 5 | Passenger, booking, seats, check-in, QR passes, boarding, baggage | Duplicate seat concurrency, cancellation releases, check-in windows, boarding replay prevention, privacy tests |
| 6 | Staff, maintenance, dependent turnaround tasks | Overlapping duty rejection, leave checks, maintenance reservation, task DAG and SLA validation |
| 7 | Socket.IO, public board, deterministic Leaflet simulation | Authorized user rooms, reconnect consistency, post-commit events, simulated-data labels |
| 8 | Analytics, transparent predictions, financial ledger and CSV/XLSX/PDF reports | Reproducible calculations, export permissions, formula-injection protection, report content tests |
| 9 | Premium responsive React UI, dark/light themes, motion, accessibility | Full navigation, loading/error/empty states, keyboard and reduced motion checks |
| 10 | End-to-end hardening, deployment, final documentation | Playwright main workflows, security review, clean install and backup/restore walkthrough |

Frontend dependencies will follow the requested React, Vite, Tailwind, Framer Motion, Lucide, Recharts, Router, Query, Hook Form, Zod and Leaflet stack when frontend implementation starts. Backend transport dependencies are added in Stage 2. Vitest covers current database foundations; Jest/Supertest and Playwright enter with HTTP and browser workflows respectively.
