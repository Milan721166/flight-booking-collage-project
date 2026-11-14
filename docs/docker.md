# Docker Compose

The app uses two containers: a Node.js API and an Nginx server for the built React frontend. It connects to the existing MySQL database. It does not create, reset, migrate or seed the database on startup.

On this workstation, the current database URL, JWT secret and admin password are already saved in `docker-compose.override.yml`. Compose loads this file automatically alongside `docker-compose.yml`; no environment file is required. The override is ignored by Git and excluded from Docker builds.

On a new checkout, copy `docker-compose.override.example.yml` to `docker-compose.override.yml` and fill in the existing database credentials, JWT secret and admin password. The admin password must match the account already stored in MySQL; editing `DEMO_PASSWORD` does not reset an existing password.

Install and start Docker Desktop with Linux containers, then run from the project root:

```powershell
docker compose config --quiet
docker compose up --build -d
docker compose ps
```

Open [the booking site](http://localhost:8080) or [admin login](http://localhost:8080/staff). Sign in with `admin@aerocore.local` and your existing password. The one-click demo login is disabled in the containers. The development app on port 5173 can keep running independently.

```powershell
docker compose logs -f api web
docker compose down
```

For an HTTPS deployment, change `APP_ORIGIN` to the public site origin and set `COOKIE_SECURE` to `"true"`. `TRUST_PROXY_HOPS=1` accounts for the Nginx proxy; the API port is only exposed on the internal container network.

The older optional local MySQL configuration is retained as `compose.mysql.yaml`. It is separate from the default app setup and requires its own environment values.

The web container waits for the API health check using [Compose startup dependencies](https://docs.docker.com/compose/how-tos/startup-order/). Nginx forwards the upgrade headers required for [WebSocket proxying](https://nginx.org/en/docs/http/websocket.html), preserving Socket.IO updates. React routes such as `/staff` and `/flights` fall back to `index.html`.
