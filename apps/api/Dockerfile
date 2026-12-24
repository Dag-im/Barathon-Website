# API image: NestJS, Prisma migrations, legacy seed source (docs/source), ffmpeg for video posters.
# ffmpeg comes from Debian and adds a large package set (check the size with: docker image ls barathon-api).
#
# Build context is the repository root (the pnpm workspace lockfile is needed, so the root is the context):
#   docker build -f apps/api/Dockerfile -t barathon-api .
# Compose does this automatically (docker compose build api).
#
# No secret is copied into the image. Secrets come from environment variables or the secrets volume at
# run time (docker/init/load-secrets.sh, docker-entrypoint.sh).

ARG NODE_IMAGE=node:22-slim
# Must match "packageManager" in the root package.json.
ARG PNPM_VERSION=10.28.0

FROM ${NODE_IMAGE} AS base
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    pnpm_config_store_dir=/pnpm/store \
    CI=true
RUN corepack enable && corepack prepare pnpm@${PNPM_VERSION} --activate
WORKDIR /repo

# Prisma generates a platform-specific query engine during the build.
# Install OpenSSL here so it detects the same ABI used by the runtime image.
FROM base AS build-base
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl \
 && rm -rf /var/lib/apt/lists/*

# Install only the api workspace and what it depends on. The manifests of the other workspace
# packages are needed so that --frozen-lockfile can validate the lockfile.
FROM build-base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN --mount=type=cache,target=/pnpm/store,sharing=locked \
    pnpm install --filter api... --frozen-lockfile

FROM deps AS build
COPY apps/api apps/api
# prisma generate (for this platform) and tsc into apps/api/dist.
RUN pnpm --filter api build
# A self-contained production node_modules for the api package (Prisma CLI and client, sharp, argon2).
# "--legacy" is required by pnpm 10 for a non-injected workspace. pnpm deploy re-installs from the store,
# so the generated Prisma client and engines are not carried over: generate them again inside /out
# (this also fetches the query and schema engines that migrate deploy needs).
RUN --mount=type=cache,target=/pnpm/store,sharing=locked \
    pnpm --filter api deploy --prod --legacy /out \
 && cd /out \
 && node node_modules/prisma/build/index.js generate --schema prisma/schema.prisma

FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production \
    PORT=4000 \
    FFMPEG_PATH=/usr/bin/ffmpeg \
    SEED_SOURCE_DIR=/app/docs/source
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates openssl ffmpeg \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build --chown=node:node /out/node_modules ./node_modules
COPY --from=build --chown=node:node /out/package.json ./package.json
COPY --from=build --chown=node:node /repo/apps/api/dist ./dist
COPY --from=build --chown=node:node /repo/apps/api/prisma ./prisma
COPY --chown=node:node docs/source ./docs/source
COPY docker/init/load-secrets.sh ./bin/load-secrets.sh
COPY apps/api/docker-entrypoint.sh ./docker-entrypoint.sh
COPY apps/api/docker-cli.sh ./cli
RUN chmod 0755 ./bin/load-secrets.sh ./docker-entrypoint.sh ./cli \
 && chown node:node /app
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=120s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/api/v1/health/live').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
ENTRYPOINT ["/app/docker-entrypoint.sh"]
