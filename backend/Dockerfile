FROM node:22-bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json
RUN npm ci --workspace backend --include-workspace-root

COPY backend ./backend
RUN DATABASE_URL=mysql://build:build@127.0.0.1:3306/build npm run db:generate -w backend \
    && npm run typecheck -w backend

ENV NODE_ENV=production HOST=0.0.0.0 PORT=4000
USER node
EXPOSE 4000
WORKDIR /app/backend
CMD ["node", "--import", "tsx", "src/server.ts"]
