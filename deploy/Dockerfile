# Digitiva OS image. Built from the repo root: docker compose -f deploy/docker-compose.yml build
# Stage "build" also runs migrations and the seed (it has the Prisma CLI); "app" is what serves.

FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# next build only needs these to exist; the real values come from .env at run time.
RUN npx prisma generate \
 && DATABASE_URL=postgresql://build:build@localhost:5432/build AUTH_SECRET=build-only-not-a-secret DAILY_JOB=off npx next build

FROM node:24-bookworm-slim AS app
# Chromium renders invoices, receipts and contracts to PDF. The fonts are embedded by the app itself.
RUN apt-get update \
 && apt-get install -y --no-install-recommends chromium ca-certificates \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    CHROMIUM_PATH=/usr/bin/chromium \
    STORAGE_DIR=/data/storage \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
RUN mkdir -p /data/storage && chown -R node:node /data
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/robots.txt').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
