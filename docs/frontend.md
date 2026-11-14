# Frontend and operations API

## Local preview

Run `npm.cmd run dev` from the repository root. Open `http://127.0.0.1:5173` and choose **Open demo workspace**. The API is on loopback port 4000; Vite proxies `/api` and `/socket.io`. Keep the local MySQL instance running. `npm.cmd run build` checks TypeScript and generates `frontend/dist`. `npm.cmd test` runs the isolated MySQL and HTTP integration suite. `npm.cmd run test:e2e -w frontend` runs browser checks against the running app using the locally installed Chrome executable configured in `frontend/playwright.config.ts` (change that path for other operating systems).

The local demo session is available only with `ENABLE_DEMO_LOGIN=true` outside production; the server binds to loopback. It uses the fictional administrator account without publishing a password. Normal email/password login works with the password supplied to the seed. Access tokens stay in browser memory; hashed rotating refresh tokens persist in MySQL and are transmitted through HttpOnly, SameSite=Strict cookies. Logout revokes the refresh token. Access tokens expire after 15 minutes.

Environment files: `.env` stores the selected connection and demo seed password; `.env.local` overrides runtime settings outside production and tests. Both are ignored and currently select the same MySQL database. The normal seed initializes booking website content, the public booking identity and seat inventory without overwriting existing content or passwords. Test execution uses an independent `TEST_DATABASE_URL`, sets `NODE_ENV=test`, and never reads local preview overrides. The older preview scripts remain restricted to local database hosts.

## Implemented screens

- Overview: database-derived flight metrics, movement charts, route map, current flights, resource summary and audit activity.
- Flights: search by flight/airline/airport, status filtering, pagination, CSV export, detail dialog and validated status changes.
- Scheduling: gate/runway timelines and a flight scheduling form. The API locks resource rows, checks airline ownership, airport membership, aircraft/gate category compatibility, availability, maintenance and reservation overlap. Aircraft buffers are 45 minutes before departure and after arrival; gate occupation is departure minus 45 through plus 10 minutes; runway separation is plus/minus 3 minutes. These are transparent academic rules, not aviation authorization.
- Infrastructure: interactive Leaflet airport network, gate/runway inventory and availability status. Route lines are illustrative; no aircraft GPS positions are claimed.
- Fleet: airline-owned aircraft, model, capacity and availability from Prisma.
- Analytics: airline flight volume, delays, status distribution and planned maintenance.
- Reports: current flight-view CSV export with spreadsheet formula escaping.
- Public flight board: a separate full-screen arrivals/departures view at `/board`, refreshed every 10 seconds.

Global airport/date filters update flight-based views. Dates and times are explicitly UTC. Airport infrastructure inventory remains independent of departure date. Dark/light preference persists locally. Sidebar collapses, mobile navigation opens as a drawer, search supports Ctrl/Cmd+K, dialogs use native focus management, and motion respects reduced-motion preferences.

## API endpoints

All responses use `{data: ...}` or `{error: {code, message, details?}}`.

| Method | Path | Access |
|---|---|---|
| GET | `/api/v1/health` | Public |
| POST | `/api/v1/auth/login` | Rate-limited public |
| POST | `/api/v1/auth/demo` | Explicit local demo mode |
| POST | `/api/v1/auth/refresh` | Refresh cookie |
| POST | `/api/v1/auth/logout` | Refresh cookie |
| GET | `/api/v1/auth/me` | Authenticated |
| GET | `/api/v1/operations` | `operations.read` |
| GET | `/api/v1/flights` | `operations.read`; search/status/page/pageSize |
| GET | `/api/v1/scheduling/catalog` | `scheduling.manage` |
| POST | `/api/v1/scheduling` | `scheduling.manage` |
| PATCH | `/api/v1/flights/:id/status` | `flights.manage` |
| GET | `/api/v1/board` | Public, limited flight display fields |

Socket.IO authenticates with the access token and joins the operations room only for authorized identities. Successful committed changes trigger client query invalidation. Operations also refresh periodically, so missed events recover. The public board uses polling. Durable outbox delivery is not claimed.

## Validation and boundaries

The MySQL/HTTP suite has 19 passing tests, covering persistence, login, permissions, input validation, resource overlap, concurrent scheduling, optimistic status concurrency, allowed transitions, public data minimization and origin restrictions.

Both Playwright browser tests pass using installed Chrome: desktop demo login, all workspace navigation, search, flight details, CSV download, resource timeline, server-rejected conflicting schedule, dark mode, session restoration; and mobile login, navigation, no horizontal overflow, public departures/arrivals display. Desktop and mobile screenshots were visually inspected. The map provider was changed to public OpenStreetMap tiles after the first screenshot exposed a key requirement from the previous provider. Chart drawing animations are disabled for immediate rendering and reduced-motion support.

The production frontend build and backend TypeScript checks pass. npm installation audit reports zero known vulnerabilities. The build currently emits a large-chunk advisory for the combined chart/map bundle; route splitting is a future performance improvement. External map tiles and optional web fonts require network access.

This is a working frontend increment, not completion of the entire ten-stage master specification. Resource editing, booking/check-in/baggage UIs, staff workflows, maintenance approval, drag-and-drop rescheduling, optimization recommendations, XLSX/PDF exports, airport-scoped role membership, full Swagger documentation and production hosting remain future work. Unimplemented modules have no navigation links or fake actions. Existing role grants protect the API; the seeded preview administrator operates across the demo network.

## Remote database

The user-provided connection was previously verified with a read-only query. Migration was blocked by automatic approval review because external schema changes were not explicitly authorized and existing contents were unknown. The remote database has not been migrated or seeded by this frontend task. To use it, review the initial SQL migration and obtain authorization for applying it and, separately, inserting fictional demo data. Do not remove the local override or start production against an uninitialized database expecting the UI to work.

## Main source files

Frontend: `frontend/src/App.tsx`, `styles.css`, `components/`, `modules/`, `services/`, `types.ts`, `main.tsx`. Build setup is in `frontend/package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`.

Backend: `backend/src/app.ts`, `server.ts`, `config/env.ts`, `database/client.ts`, `core/errors.ts`, `modules/auth/`, `modules/operations/`, `modules/scheduling/`. Tests are in `backend/tests/`; local-only preview seed is `backend/scripts/seed-preview.ts`.
