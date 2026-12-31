# System Overview & Communication Contracts

- **Core Architecture:** See [02-system-architecture.md](../02-system-architecture.md).
- **Frontend:** Vite + React SPA communicating over `/api/v1` with `credentials: "include"`.
- **Backend:** Express 5 / TypeScript modular monolith executing routes -> middleware -> controller -> service -> Prisma/SQL.
- **Database:** PostgreSQL 16 (with `pgvector` extension enabled) storing normalized entities plus validated `JSONB` payloads for blocks, database configs/cells, and snapshots.
