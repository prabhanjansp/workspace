# ============================================================================
# WorkSpace Frontend — Multi-Stage Production Dockerfile
# Build from repository root: docker build -f frontend/Dockerfile .
# Serves built static Vite assets on port 8080 as unprivileged nginx user
# and proxies /api/ + /socket.io/ WebSocket traffic to backend:4000.
# ============================================================================

FROM node:22-bookworm-slim AS builder
WORKDIR /app

COPY package.json package-lock.json ./
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/

RUN npm ci --workspace=frontend --include-workspace-root

ARG VITE_API_BASE_URL=/api/v1
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL

COPY frontend ./frontend

RUN npm run build --workspace=frontend

FROM nginxinc/nginx-unprivileged:1.27-alpine AS runner

COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/frontend/dist /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q --spider http://127.0.0.1:8080/nginx-health || exit 1
