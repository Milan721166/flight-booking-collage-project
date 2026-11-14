# Docker Compose

The app uses two containers: a Node.js API and an Nginx server for the built React frontend. It connects to the existing MySQL database. It does not create, reset, migrate or seed the database on startup. The base Compose file reads connection settings from the deployment environment; no database credentials are hardcoded in Git.

On this workstation, the current database URL, JWT secret and admin password are already saved in `docker-compose.override.yml`. A local port mapping for `127.0.0.1:8080` is also in that override. Compose loads this file automatically alongside `docker-compose.yml` when no explicit `-f` option is used. The override is ignored by Git and excluded from Docker builds. Compose may warn that base-file variables are unset before applying the valid values from the local override.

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

## Coolify deployment

Coolify uses the committed `docker-compose.yml` with an explicit `-f` option. The private override on your workstation is not uploaded and is not loaded by that deployment command. Runtime variables must be set in the Coolify application itself.

1. Update/reload the Compose definition from the latest Git commit.
2. Open **Environment Variables** and add `DATABASE_URL` (the existing MySQL URL), `JWT_SECRET` (a private secret at least 32 characters long), `APP_ORIGIN` (the actual website origin, such as `https://booking.example.com`), `COOKIE_SECURE=true` for HTTPS, and `TRUST_PROXY_HOPS=2` for Coolify's proxy plus Nginx. Use `COOKIE_SECURE=false` for an HTTP-only deployment. These are runtime values; the image build does not need the database credentials.
3. Assign the public domain to the **web** service, internal port **80**. The base Compose file does not publish host port 8080, avoiding port collisions on the deployment server.
4. Save the settings and redeploy the latest commit. Existing database contents and the admin password remain unchanged.

`.env.coolify.example` lists the settings without credentials. On the original workstation, `.env.coolify` contains the existing private connection and JWT values; replace its `APP_ORIGIN` example with the real website origin before pasting into Coolify. Neither `.env.coolify` nor the private Compose override is committed.

If the API is still unhealthy, inspect **Runtime Logs → api**. The deployment log only reports the failed dependency; the API log explains missing variables, database access failures or other startup errors. Startup validation now explains missing/example credentials without printing the connection URL or secret. Keep the health check enabled: the web service should wait until the API can start.

Coolify discovers `${VARIABLE}` references in the Compose definition as editable variables. See the official [Coolify environment variable guide](https://coolify.io/docs/applications/configuration/environment-variables) and [Docker Compose deployment guide](https://coolify.io/docs/applications/builds/docker-compose).

The older optional local MySQL configuration is retained as `compose.mysql.yaml`. It is separate from the default app setup and requires its own environment values.

The web container waits for the API health check using [Compose startup dependencies](https://docs.docker.com/compose/how-tos/startup-order/). Nginx forwards the upgrade headers required for [WebSocket proxying](https://nginx.org/en/docs/http/websocket.html), preserving Socket.IO updates. React routes such as `/staff` and `/flights` fall back to `index.html`.
