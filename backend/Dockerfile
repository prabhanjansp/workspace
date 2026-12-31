# ============================================================================
# WorkSpace Backend — Multi-Stage Production Dockerfile
# Build from repository root: docker build -f backend/Dockerfile .
# Targets:
#   - runner (default): minimal production API container (non-root node user)
#   - migrator: runs `prisma migrate deploy` prior to app traffic rollout
# ============================================================================

FROM node:22-bookworm-slim AS deps
WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/

RUN npm ci --workspace=backend --include-workspace-root

FROM deps AS builder
WORKDIR /app

COPY backend/tsconfig.json backend/tsconfig.build.json ./backend/
COPY backend/prisma ./backend/prisma
COPY backend/scripts ./backend/scripts
COPY backend/src ./backend/src

RUN npm run prisma:generate --workspace=backend \
  && npm run build --workspace=backend \
  && mkdir -p /app/node_modules/.prisma /app/backend/node_modules/.prisma \
  && if [ -d /app/node_modules/.prisma/client ] && [ ! -d /app/backend/node_modules/.prisma/client ]; then cp -a /app/node_modules/.prisma/client /app/backend/node_modules/.prisma/; fi \
  && if [ -d /app/backend/node_modules/.prisma/client ] && [ ! -d /app/node_modules/.prisma/client ]; then cp -a /app/backend/node_modules/.prisma/client /app/node_modules/.prisma/; fi

FROM builder AS migrator
WORKDIR /app
ENV NODE_ENV=production
USER node
CMD ["npm", "run", "prisma:deploy", "--workspace=backend"]

FROM node:22-bookworm-slim AS prod-deps
WORKDIR /app

COPY package.json package-lock.json ./
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/

RUN npm ci --workspace=backend --include-workspace-root --omit=dev \
  && mkdir -p /app/backend/node_modules \
  && npm cache clean --force

FROM node:22-bookworm-slim AS runner
WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
ENV PORT=4000

COPY --chown=node:node --from=prod-deps /app/node_modules ./node_modules
COPY --chown=node:node --from=prod-deps /app/backend/node_modules ./backend/node_modules
COPY --chown=node:node --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --chown=node:node --from=builder /app/backend/node_modules/.prisma ./backend/node_modules/.prisma
COPY --chown=node:node --from=builder /app/backend/dist ./backend/dist
COPY --chown=node:node --from=builder /app/backend/prisma ./backend/prisma
COPY --chown=node:node backend/package.json ./backend/package.json
COPY --chown=node:node package.json ./package.json

USER node
EXPOSE 4000

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD curl -fsS http://127.0.0.1:4000/api/v1/health || exit 1

CMD ["node", "backend/dist/server.js"]
