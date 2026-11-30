# syntax=docker/dockerfile:1
# Production image for the public site and admin (Next.js standalone output).
# Build context: repository root (the workspace lockfile is needed).
FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate
WORKDIR /repo

FROM base AS deps
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --filter web... --frozen-lockfile

FROM deps AS build
COPY apps/web apps/web
# Public variables are inlined at build time. The API must be reachable at API_INTERNAL_URL during the build
# so ISR pages can be prerendered. Mock mode must never be enabled here.
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_API_BASE_PATH=/api/v1
ARG NEXT_PUBLIC_MEDIA_BASE_URL
ARG NEXT_PUBLIC_DEFAULT_LOCALE=en
ARG NEXT_PUBLIC_ENABLE_INDEXING=true
ARG NEXT_PUBLIC_DEVELOPER_URL=
ARG API_INTERNAL_URL=http://api:3001
# Origin that serves /media/* (MinIO or CDN). Rewrites are fixed at build time, so pass the same value at build and run.
ARG MEDIA_PROXY_TARGET=
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_USE_MOCKS=0 API_INTERNAL_URL=${API_INTERNAL_URL} MEDIA_PROXY_TARGET=${MEDIA_PROXY_TARGET}
# Builds the standalone server and copies static assets next to it (scripts/prepare-standalone.mjs).
RUN pnpm --filter web build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /repo/apps/web/.next/standalone ./
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1
# Run the standalone server directly. Do not use `next start` with output: standalone.
CMD ["node", "apps/web/server.js"]
