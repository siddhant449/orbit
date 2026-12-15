# Orbit as one always-on container (Railway, Fly, Render or any Docker host).
# The app runs with `next start` from apps/web, not a standalone bundle: the document parser is a worker
# thread loaded by file path (packages/knowledge/src/extract/*.mjs), which needs the workspace on disk.
# Host settings live on the host, not in this repo: one replica (stream state and background jobs are in process),
# health check on /api/health, a volume for STORAGE_LOCAL_ROOT, and a daily call to /api/cron/daily with CRON_SECRET.

FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1 CI=1
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g corepack@latest \
  && corepack enable
WORKDIR /app

FROM base AS build
# Dependencies first, so a code change does not download them again.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN pnpm fetch
COPY . .
# Prisma's config reads DATABASE_URL even to generate the client. Nothing connects during the build.
ENV DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build
RUN pnpm install --frozen-lockfile --offline
# The only values compiled into the browser bundle. All are public by design (Clerk's publishable key and page paths).
ARG NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
ARG NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
ARG NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
ARG NEXT_PUBLIC_CLERK_KEYLESS_DISABLED=1
ENV NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=$NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY \
  NEXT_PUBLIC_CLERK_SIGN_IN_URL=$NEXT_PUBLIC_CLERK_SIGN_IN_URL \
  NEXT_PUBLIC_CLERK_SIGN_UP_URL=$NEXT_PUBLIC_CLERK_SIGN_UP_URL \
  NEXT_PUBLIC_CLERK_KEYLESS_DISABLED=$NEXT_PUBLIC_CLERK_KEYLESS_DISABLED
RUN test -n "$NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY" || (echo "Set NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY as a build variable" && exit 1)
RUN pnpm --filter @brandloop/web build

FROM base AS run
ENV NODE_ENV=production
COPY --from=build /app /app
WORKDIR /app/apps/web
# Runs as root on purpose: a mounted volume (private uploads, STORAGE_LOCAL_ROOT) is owned by root on Railway and Fly.
EXPOSE 3000
CMD ["sh", "-c", "exec node_modules/.bin/next start -H 0.0.0.0 -p ${PORT:-3000}"]
