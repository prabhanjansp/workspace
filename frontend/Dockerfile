FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json ./
COPY frontend/package.json ./frontend/
RUN npm install --workspace=frontend --include-workspace-root=false

COPY frontend/ ./frontend/
RUN npm run build --workspace=frontend

FROM nginx:1.27-alpine AS runner
COPY --from=builder /app/frontend/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
