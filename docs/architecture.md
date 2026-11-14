# AEROCORE architecture

This document records the Stage 1 architecture baseline and later-stage plan. The current frontend/API increment is documented in [frontend.md](frontend.md). Academic simulation, never an operational aviation authority or live tracking service.

## Deployment and layers

One modular Express application owns the MySQL database. React/Vite is a separately built presentation client. Both use TypeScript. Future HTTP endpoints live under `/api/v1`; Socket.IO publishes committed events. Prisma belongs exclusively to infrastructure repositories. Controllers validate DTOs, authenticate and authorize requests, invoke application services, and serialize responses. Domain policies never import Express, React, or Prisma. Services coordinate repositories and transactions through injected interfaces.

```mermaid
flowchart LR
  UI[React presentation] --> API[Express controllers and validation]
  API --> AUTH[Authentication and permission middleware]
  AUTH --> APP[Application services]
  APP --> DOMAIN[Domain policies and scheduling engine]
  APP --> REPO[Repository interfaces]
  REPO --> PRISMA[Prisma repositories]
  PRISMA --> DB[(MySQL 8)]
  APP --> EVENTS[Committed domain events]
  EVENTS --> SOCKET[Socket.IO user rooms]
  SOCKET --> UI
```

Module layout in Stages 2–8: `routes.ts`, `controller.ts`, `service.ts`, `repository.ts`, `validators.ts`, `types.ts`, and tests. Avoid empty placeholder modules in Stage 1. Cross-module writes go through application services; reporting may use read-only projections. Shared infrastructure contains logging, errors, transaction handling, identity context, and response contracts. Future API success envelope: `{ data, meta? }`; failure: `{ error: { code, message, details?, requestId } }`. Pagination has capped page size, allowlisted sorting, and stable tie-breaking IDs.

## Module dependency plan

| Module | Dependencies | Owns |
|---|---|---|
| Identity | core | users, roles, permissions, refresh tokens |
| Infrastructure | identity | airports, terminals, concourses, gates, runways, stands, taxiways |
| Fleet | identity, infrastructure | airlines, aircraft types, aircraft, aircraft service periods |
| Scheduling | infrastructure, fleet, staff, maintenance read ports | schedules, allocations, reservations, conflicts, optimization |
| Passenger journey | identity, scheduling, fleet read ports | passengers, bookings, seats, check-in, boarding |
| Baggage | passenger journey, scheduling | baggage, scans, reconciliation |
| Staff | identity, infrastructure | departments, shifts, attendance, assignments, leave |
| Maintenance | fleet, infrastructure, staff, reservation port | planned maintenance and completed work |
| Ground operations | scheduling, staff, baggage, maintenance read ports | turnaround checklists, tasks, dependencies, events |
| Notifications | committed event subscriptions, identity | recipient-specific history |
| Analytics / reports | read ports across domains | reproducible estimates, period snapshots, exports, financial ledger |

Scheduling and maintenance share a reservation application service rather than calling each other recursively. Staff conflict checks use the same locking contract. No ORM entities leak into frontend DTOs. Airline administrators and passengers require row-level ownership checks in addition to permission checks. Airport-scoped roles require an airport membership model before Stage 2 authorization acceptance; Stage 1 role grants alone are not authorization enforcement.

## Data design

The complete 56-model relationship graph is [er-diagram.mmd](er-diagram.mmd). `backend/prisma/schema.prisma` is the deployable schema; `scripts/build-schema.mjs` maintains its compact source. UUID primary keys use 36-character columns, restrictive foreign keys prevent accidental cascading deletion, composite keys enforce business uniqueness, and timestamps use UTC by application contract. Money and coordinates use decimal storage. Airport IANA timezones govern display and recurring schedule expansion, with explicit handling for DST gaps and ambiguous times.

Operational status enums are constrained at the database layer. Other evolving workflow states are strings, to be restricted by Stage-specific DTO and transition policies. MySQL cannot enforce temporal overlap exclusion through ordinary unique constraints. Seat assignments uniquely reserve a seat per schedule; cancellation must explicitly release the assignment transactionally. Historical allocation rows remain immutable and are superseded with `active=false`.

`ReservableResource` provides one lock row per aircraft, gate, runway, or staff member. Exactly one target must be set. Reservations must have `start < end`, and exactly one schedule or maintenance owner. The SQL migration adds these CHECK constraints. Allocation compatibility, positive quantities, itinerary consistency, flight arrival after departure, resource/airport associations, and ownership checks require service validation and tests in their implementation stage.

## Concurrency contract (Stage 4 implementation)

1. Begin a transaction and lock all involved `reservable_resources` rows with `SELECT ... FOR UPDATE`, in sorted ID order.
2. Verify availability, approved maintenance, airport membership, aircraft/gate compatibility, aircraft turnaround, runway separation, staff duty and terminal capacity.
3. Query unreleased intervals using `existing.start < proposed.end AND existing.end > proposed.start`; expand intervals by configurable buffers. Back-to-back intervals are allowed only after buffers.
4. Reject with a structured conflict including severity, explanation and feasible alternatives. Recommendations never overwrite allocations.
5. After explicit application of a recommendation, write allocation, reservations, history and audit records atomically. Use schedule `version` for optimistic concurrency. Retry bounded deadlocks.
6. Publish notifications only after commit. Add a transactional outbox before requiring guaranteed delivery; Stage 1 does not claim durable real-time delivery.

Optimization scores compare feasible candidates using weighted delay minutes, resource changes, idle time and turnaround penalties. Infeasible candidates cannot win through weighting. Record weights, candidate explanations and simulation clock in each optimization run. Historical predictions must identify their deterministic method, sample period and uncertainty; no actual aviation forecast claims.

## Security and privacy plan

Stage 2 implements short-lived JWT access tokens, hashed rotating refresh tokens, bcrypt passwords, login throttles, backend permission and ownership enforcement, restricted CORS, request size limits, security headers and structured redacted audit events. Secure HttpOnly refresh cookies require CSRF protection and appropriate SameSite settings. Secrets stay in environment variables. Seed requires a supplied password and stores only bcrypt hashes. Passenger identity fields are ciphertext placeholders: encryption and key management must exist before accepting actual personal information. Demo records use reserved `.invalid` email addresses and invented identities.

## Main use cases and data flow

```mermaid
flowchart TD
  Officer[Flight operations officer] --> Plan[Propose schedule]
  Plan --> Validate[Validate and authorize]
  Validate --> Lock[Lock resource rows]
  Lock --> Conflict{Feasible?}
  Conflict -->|No| Alternatives[Explain conflict and suggest alternatives]
  Conflict -->|Yes| Persist[Commit reservations and history]
  Persist --> Notify[Notify operational users]
  Passenger[Passenger] --> Book[Book available flight and seat]
  Book --> Checkin[Check in within allowed window]
  Checkin --> Board[Verify single-use boarding eligibility]
  Ground[Ground supervisor] --> Tasks[Manage dependent turnaround tasks]
  Engineer[Maintenance engineer] --> Maintenance[Approve maintenance with reservation checks]
  Finance[Finance manager] --> Reports[Export authorized aggregated reports]
```

## Decisions and boundaries

No server, frontend, authentication endpoint, scheduling engine or forecast exists in Stage 1. Schema and seed demonstrate persistence, not implemented workflows. Derived dashboard totals will be computed from repositories, not seeded as fake dashboard values. Operational metrics and forecasts are timestamped historical snapshots. Stage 3 adds airport membership and detailed compatibility/configuration tables as actual policies are implemented. Stage 4 adds conflict resolution events and recurring-series exceptions; Stage 5 adds check-in windows and passenger retention policy; Stage 7 adds an outbox if guaranteed notification delivery is required. Each addition needs a forward migration.
