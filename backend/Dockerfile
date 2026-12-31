# Stage 1: Build
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json ./
COPY backend/package.json ./backend/
RUN npm install --workspace=backend --include-workspace-root=false

COPY backend/ ./backend/
RUN npx prisma generate --schema=backend/prisma/schema.prisma
RUN npm run build --workspace=backend

# Stage 2: Runtime
FROM node:22-alpine AS runner
WORKDIR /app/backend

ENV NODE_ENV=production
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

COPY --from=builder /app/node_modules /app/node_modules
COPY --from=builder /app/backend/package.json ./package.json
COPY --from=builder /app/backend/dist ./dist
COPY --from=builder /app/backend/prisma ./prisma

USER appuser
EXPOSE 4000

CMD ["node", "dist/server.js"]
