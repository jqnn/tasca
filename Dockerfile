# syntax=docker/dockerfile:1

ARG NODE_VERSION=22

# ---------------------------------------------------------------------------
# base: shared runtime packages (OpenSSL is required by the Prisma engines)
# ---------------------------------------------------------------------------
FROM node:${NODE_VERSION}-slim AS base
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 \
  CHECKPOINT_DISABLE=1 \
  PRISMA_HIDE_UPDATE_MESSAGE=1

# ---------------------------------------------------------------------------
# deps: install all dependencies (incl. dev) for the build
# ---------------------------------------------------------------------------
FROM base AS deps
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
# `postinstall` runs `prisma generate`, which needs the schema.
COPY prisma/schema.prisma ./prisma/schema.prisma
RUN npm ci

# ---------------------------------------------------------------------------
# builder: build the Next.js standalone server and the seed script
# ---------------------------------------------------------------------------
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV SKIP_ENV_VALIDATION=1
# The seed is bundled to plain JS (no tsx at runtime). Native modules stay
# external (e.g. @node-rs/argon2); the @node-rs directory is created so the
# COPY in the runner also works while no such module is installed.
RUN npm run build \
  && npm run db:seed:build \
  && mkdir -p node_modules/@node-rs

# ---------------------------------------------------------------------------
# prisma-cli: a minimal, production-only install of the Prisma CLI (same
# version as in package-lock.json) for `prisma migrate deploy` at startup
# ---------------------------------------------------------------------------
FROM base AS prisma-cli
WORKDIR /opt/prisma-cli
COPY package-lock.json /tmp/package-lock.json
RUN PRISMA_VERSION="$(node -p "require('/tmp/package-lock.json').packages['node_modules/prisma'].version")" \
  && echo '{"name":"tasca-prisma-cli","private":true}' > package.json \
  && npm install --omit=dev --no-audit --no-fund "prisma@${PRISMA_VERSION}" \
  && npm cache clean --force \
  && rm /tmp/package-lock.json

# ---------------------------------------------------------------------------
# runner: only the standalone output, static assets, Prisma schema/migrations,
# the Prisma CLI and the compiled seed
# ---------------------------------------------------------------------------
FROM base AS runner
ENV NODE_ENV=production \
  PORT=3000 \
  HOSTNAME=0.0.0.0

COPY --from=prisma-cli /opt/prisma-cli /opt/prisma-cli

COPY --from=builder /app/public ./public
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static

# Prisma client + query engine (also used by the seed and the entrypoint)
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma/client ./node_modules/@prisma/client
COPY --from=builder /app/node_modules/@node-rs ./node_modules/@node-rs

COPY --from=builder /app/prisma/schema.prisma ./prisma/schema.prisma
COPY --from=builder /app/prisma/migrations ./prisma/migrations
COPY --from=builder /app/dist/seed.mjs ./dist/seed.mjs

COPY --chmod=0755 docker-entrypoint.sh /app/docker-entrypoint.sh

USER node

EXPOSE 3000

ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["node", "server.js"]
