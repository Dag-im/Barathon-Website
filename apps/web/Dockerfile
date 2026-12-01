# Web image: public site and admin (Next.js standalone server).
#
# Build context is the repository root:
#   docker build -f apps/web/Dockerfile --build-arg NEXT_PUBLIC_SITE_URL=https://example.com -t barathon-web .
# Compose passes the NEXT_PUBLIC_* build args from PUBLIC_SITE_URL. They are inlined into the JavaScript
# at build time, so changing the public URL means rebuilding this image (docker compose build web).
#
# Server-side settings (API_INTERNAL_URL, REVALIDATE_SECRET, PREVIEW_SECRET) are read at run time.

ARG NODE_IMAGE=node:22-slim
# Must match "packageManager" in the root package.json.
ARG PNPM_VERSION=10.28.0

FROM ${NODE_IMAGE} AS base
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    pnpm_config_store_dir=/pnpm/store \
    CI=true \
    NEXT_TELEMETRY_DISABLED=1
RUN corepack enable && corepack prepare pnpm@${PNPM_VERSION} --activate
WORKDIR /repo

FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN --mount=type=cache,target=/pnpm/store,sharing=locked \
    pnpm install --filter web... --frozen-lockfile

FROM deps AS build
# Public values, inlined into the client bundle. Mock mode must never be enabled in an image.
ARG NEXT_PUBLIC_SITE_URL=http://localhost:8080
ARG NEXT_PUBLIC_MEDIA_BASE_URL=http://localhost:8080/media
ARG NEXT_PUBLIC_API_BASE_PATH=/api/v1
ARG NEXT_PUBLIC_DEFAULT_LOCALE=en
ARG NEXT_PUBLIC_ENABLE_INDEXING=false
ENV NEXT_PUBLIC_USE_MOCKS=0
COPY apps/web apps/web
# next build, then scripts/prepare-standalone.mjs copies static assets next to the standalone server.
RUN pnpm --filter web build

FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY docker/init/load-secrets.sh ./bin/load-secrets.sh
COPY docker/web-entrypoint.sh ./docker-entrypoint.sh
RUN chmod 0755 ./bin/load-secrets.sh ./docker-entrypoint.sh
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
ENTRYPOINT ["/app/docker-entrypoint.sh"]
