# AEROCORE

Intelligent airport operations and flight scheduling **academic simulation**.

This repository includes a **working React frontend and Express API** on top of the Stage 1 database foundation: authenticated dashboards, flight search and status updates, conflict-checked scheduling, resource timelines, maps, fleet views, analytics, CSV exports and a public flight board.

## Run the application

```powershell
npm.cmd ci
npm.cmd run db:generate
npm.cmd run dev
```

Open **http://127.0.0.1:5173** and choose **Open demo workspace**. The API runs at **http://127.0.0.1:4000**. Both servers bind to loopback. Run `npm.cmd run build` for the TypeScript checks and frontend build.

The selected database connection is stored in ignored `backend/.env` and `backend/.env.local`. The selected MySQL database is configured for booking with airports, airlines, aircraft, seats, resources, routes, future departures and website content. Flight search and availability are fetched from this database. Production ignores local overrides.

To add a bookable flight, open `/staff`, choose **Open demo workspace**, then **Administration**. Add the flight number and airports under **Flight routes**, then add its aircraft and departure/arrival times under **Flight schedules**. New aircraft receive economy seats automatically. Future scheduled flights with an available aircraft appear at `/book`. Admin can reserve the same inventory under **Reservations → Add reservation**; public visitors can search and select a seat at `/book`. Both paths prevent duplicate seat reservations. Times are UTC; the demo simulation clock can be changed in Administration.

[Frontend setup, API endpoints and current limits](docs/frontend.md)


- [Architecture, policies and module dependency plan](docs/architecture.md)
- [Complete ER diagram (Mermaid)](docs/er-diagram.mmd)
- [Ten-stage roadmap and acceptance gates](docs/roadmap.md)
- [Validation and deployment notes](docs/testing.md)

## Requirements and installation

Node.js 22.12+ and npm; MySQL 8.0.16+ (CHECK constraint enforcement) or Docker Compose. Run from the repository root:

```powershell
npm.cmd ci
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
```

Create an empty `aerocore` database and a dedicated user with migration privileges. Set `DATABASE_URL` in `backend/.env` and supply a private `DEMO_PASSWORD` of at least 12 characters. Never commit that file. For Docker, set `MYSQL_PASSWORD` and `MYSQL_ROOT_PASSWORD` in the shell, then run `docker compose -f compose.mysql.yaml up -d --wait`; use matching credentials in `DATABASE_URL`.

```powershell
npm.cmd run db:validate
npm.cmd run db:generate
npm.cmd run db:deploy
npm.cmd run db:seed
npm.cmd run typecheck
npm.cmd test
```

Database integration tests require `TEST_DATABASE_URL` pointing at a **separate empty test database**. See [testing notes](docs/testing.md). Configure JWT_SECRET and APP_ORIGIN before starting the API; see the environment examples.

## Demo identity and data

The seed creates `admin@aerocore.local` with your supplied password, all 15 requested role records, permission mappings, Delhi/Mumbai/Dubai infrastructure, three airlines, two aircraft models, three flights, passengers, bookings, seats, baggage, employees and draft maintenance periods. Login is now available through the API and frontend. The fixed simulated date is November 12, 2026 UTC; these are not current live flights. Seeding again preserves existing identities and passwords rather than resetting them.

The local verification database, when present, lives under ignored `.local-mysql/` on loopback port 3307. Its generated credentials live only in ignored `backend/.env`. It is a development database, not a Windows service. Follow the normal MySQL shutdown procedure before removing its data directory.

To initialize booking data without creating passenger reservations, run `npm.cmd run db:seed:booking`. It preserves existing records and the admin password and adds seven days of future departures using the scheduling conflict checks. No background job regenerates deleted data; rerun the command only when you want to add setup records again. Each admin collection has Edit and Delete buttons. Cancel and delete reservations before deleting their flight schedules, then remove routes or allocated resources. Deleting an unused aircraft also removes its generated seats.
For the containerized app using your existing MySQL database, follow [Docker Compose setup](docs/docker.md). Run `docker compose up --build -d`, then open `http://localhost:8080`. Private connection settings belong in the Git-ignored `docker-compose.override.yml`; a placeholder example is included for new checkouts.