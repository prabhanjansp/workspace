# Phase 0 Learning Guide — Project Foundation, HTTP, Express, PostgreSQL & TypeScript

This guide follows our 12-step teaching framework for the core concepts introduced in **Phase 0**.

---

## Concept 1: The Node.js Event Loop & Layered Express Architecture

1. **Concept Introduction:** Node.js runs your JavaScript/TypeScript on a single main thread using an **event loop**, delegating slow I/O (database queries, network calls, file reads) asynchronously so thousands of concurrent requests don't block each other.
2. **Why It Exists:** Traditional thread-per-request servers allocate heavy OS stack memory per connection. Non-blocking I/O handles high concurrency efficiently—as long as you never block the event loop with synchronous CPU loops or sync file calls.
3. **Internal Working:** Express receives an incoming HTTP socket request, wraps it in `(req, res)`, and runs middleware functions sequentially (`next()`) until a route handler sends a response or passes an error to `next(err)`.
4. **Architecture Diagram:** See `docs/diagrams/03-backend-architecture.mmd`.
5. **Real-World Example:** `GET /api/v1/health` attaches a unique `X-Request-Id`, applies `helmet` security headers, queries `SELECT 1` via Prisma asynchronously, and formats `{ success: true, data: ... }`.
6. **Code Demonstration:** Implemented in `backend/src/app.ts` and `backend/src/modules/health/`.
7. **Project Implementation:** `createApp()` is separated from `server.ts` so Supertest can import the Express app directly in tests without binding a TCP port.
8. **Testing:** Run `npm test --workspace=backend` to execute unit + Supertest integration tests.
9. **Common Mistakes:** Putting database queries directly inside routes/controllers; using `app.listen()` inside `app.ts` (breaks clean testing); returning inconsistent error shapes; missing `SIGTERM` graceful shutdown.
10. **Hands-On Exercise (Attempt Before Asking for Solution):**
    - **Objective:** Build an independent Node HTTP ping endpoint and a custom Express timing middleware.
    - **Requirements:** Create a small scratch script or local module that measures request duration using `process.hrtime.bigint()` and attaches an `X-Response-Time-Ms` header before sending the JSON response.
    - **Expected Output:** `curl -i http://localhost:4000/api/v1/health` includes `X-Response-Time-Ms: <number>`.
    - **Hints:** Use `res.on('finish', ...)` or wrap `res.end`? Wait—headers cannot be modified *after* `res.writeHead`/`res.json` sends them! Look up Express `on-headers` pattern or measure inside `res` hooks before headers flush.
    - **Validation Criteria:** Header appears on every `/api/v1/*` response with sub-millisecond precision without throwing `ERR_HTTP_HEADERS_SENT`.
11. **Review Questions:**
    - Why do we separate `app.ts` from `server.ts`?
    - What happens if an async Express route throws an unhandled error without forwarding it to `errorHandler`?
    - Why does `Zod` validate `process.env` at startup instead of reading `process.env.DATABASE_URL` lazily inside a service?
12. **Interview Preparation:**
    - *Q: How does Express distinguish regular middleware from error-handling middleware?*  
      **A:** By function arity (`err, req, res, next` — 4 parameters instead of 3).
    - *Q: What happens to PostgreSQL connections if a Node container is killed abruptly without graceful shutdown?*  
      **A:** Open transactions stay locked until TCP timeouts expire, exhausting connection pool limits during rolling deployments.
