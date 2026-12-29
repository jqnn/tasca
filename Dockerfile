# syntax=docker/dockerfile:1

# Versions are written directly into the FROM lines, because Dependabot does not
# update them when they come from an ARG.

# ---------------------------------------------------------------------------
# bun: official Bun image, only used as source of the binary. Bun is only the
# package manager at build time (keep the version in step with `packageManager`
# in package.json); Node.js runs the app.
# ---------------------------------------------------------------------------
FROM oven/bun:1.5.0-alpine AS bun

# ---------------------------------------------------------------------------
# node: official Node image, used for building and as source of the binary.
# Its Alpine version must match the runner stage, which gets the binary copied
# into a plain Alpine image. Dependabot only raises the one there, so change
# this one in the same pull request.
# ---------------------------------------------------------------------------
FROM node:26-alpine3.25 AS node

# ---------------------------------------------------------------------------
# base: build base (OpenSSL is required to detect/load the Prisma engines)
# ---------------------------------------------------------------------------
FROM node AS base
RUN apk add --no-cache openssl
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 \
  CHECKPOINT_DISABLE=1 \
  PRISMA_HIDE_UPDATE_MESSAGE=1

# ---------------------------------------------------------------------------
# deps: install all dependencies (incl. dev) for the build
# ---------------------------------------------------------------------------
FROM base AS deps
# Fallback toolchain for native modules without a prebuilt musl binary.
RUN apk add --no-cache python3 make g++
COPY package.json bun.lock ./
# `postinstall` runs `prisma generate`, which needs the schema.
COPY prisma/schema.prisma ./prisma/schema.prisma
RUN --mount=type=cache,target=/root/.bun/install/cache \
  bun install --frozen-lockfile

# ---------------------------------------------------------------------------
# builder: build the Next.js standalone server
# ---------------------------------------------------------------------------
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV SKIP_ENV_VALIDATION=1
# The @node-rs directory is created so the COPY in the app stage also works
# while no such native module is installed.
RUN bun run build \
  && mkdir -p node_modules/@node-rs

# ---------------------------------------------------------------------------
# app: assemble everything that ends up in /app in one directory, so files
# are not duplicated across layers (the standalone output already contains
# parts of node_modules) and unused files can be pruned
# ---------------------------------------------------------------------------
FROM base AS app
WORKDIR /out

COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

# Prisma client + query engine (also used to apply the migrations at start)
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma/client ./node_modules/@prisma/client
COPY --from=builder /app/node_modules/@node-rs ./node_modules/@node-rs

# Applied by the server itself at start (src/server/setup/migrate.ts); the
# image contains no Prisma CLI.
COPY --from=builder /app/prisma/migrations ./prisma/migrations

# Prune what is never loaded at runtime:
# - sharp/libvips: only used by the Next.js image optimizer, which is
#   disabled (`images.unoptimized` in next.config.js)
# - Prisma runtimes for edge/wasm/react-native and their WASM engines (the
#   Node library engine in node_modules/.prisma/client is used instead)
# - source maps and type declarations
RUN rm -rf node_modules/sharp node_modules/@img \
  && cd node_modules/@prisma/client/runtime \
  && rm -f edge*.js wasm*.js react-native.js query_engine_bg.* query_compiler_bg.* \
  && cd /out \
  && find . \( -name '*.map' -o -name '*.d.ts' -o -name '*.d.mts' -o -name '*.wasm' \) -type f -delete

# ---------------------------------------------------------------------------
# runner: plain Alpine + the Node binary and the app (no npm, npx, yarn,
# corepack or bun). Keep the Alpine version in step with the node stage.
# ---------------------------------------------------------------------------
FROM alpine:3.25 AS runner
# The upgrade brings in security fixes that are newer than the base image.
RUN apk upgrade --no-cache \
  && apk add --no-cache libatomic libstdc++ openssl \
  && addgroup -g 1000 node \
  && adduser -u 1000 -G node -s /bin/sh -D node

COPY --from=node /usr/local/bin/node /usr/local/bin/node
# Fails the build if a library that Node.js needs is missing here.
RUN node --version

WORKDIR /app
ENV NODE_ENV=production \
  PORT=3000 \
  HOSTNAME=0.0.0.0 \
  NEXT_TELEMETRY_DISABLED=1 \
  CHECKPOINT_DISABLE=1 \
  PRISMA_HIDE_UPDATE_MESSAGE=1

COPY --from=app --chown=node:node /out ./

USER node

EXPOSE 3000

# Applies pending migrations before serving (see src/instrumentation.ts).
CMD ["node", "server.js"]
