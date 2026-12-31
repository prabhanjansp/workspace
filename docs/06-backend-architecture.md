# WorkSpace — Backend Architecture

**Version:** 1.0.0  
**Last Updated:** 2026-12-31

---

## 1. Layered Request Lifecycle

Every backend feature strictly separates HTTP transport, authorization, business logic, and database persistence:

```text
HTTP Request
  -> Express Global Middleware (requestId, helmet, cors, cookieParser, json, rateLimit)
  -> Route Definition (/api/v1/<module>)
  -> Route Middleware (requireAuth -> requireWorkspaceRole -> validate(zodSchema))
  -> Controller (reads validated req, invokes Service, formats ApiResponse)
  -> Service (enforces domain invariants, orchestrates transactions, emits events)
  -> Repository / Prisma (executes SQL/Prisma queries, returns typed models)
  -> PostgreSQL
```

### Why Thin Controllers & Dedicated Services?
- **Testability:** Services can be unit-tested cleanly without constructing Express `req`/`res` objects.
- **Reusability:** Both an HTTP controller and a Socket.IO handler (or background job) can call the same `PageService` method without duplicating permission or business rules.
- **Maintainability:** SQL/Prisma details live in repositories; HTTP status codes stay in controllers/errors; domain invariants live in services.

---

## 2. Folder Structure

```text
backend/
├── prisma/
│   └── schema.prisma
├── src/
│   ├── config/               # Env validation (Zod), Prisma client singleton, CORS, Logger
│   ├── middleware/           # errorHandler, notFound, requestId, validate, rateLimit, auth, rbac
│   ├── shared/
│   │   ├── errors/           # AppError hierarchy (BadRequest, Unauthorized, Forbidden, NotFound, Conflict)
│   │   ├── http/             # sendSuccess(), sendCreated(), pagination helpers
│   │   └── types/            # Shared TypeScript interfaces
│   ├── modules/              # Feature modules (each owns routes, controller, service, repository, schema)
│   │   ├── health/           # Phase 0: Liveness & DB readiness checks
│   │   ├── auth/             # Phase 1
│   │   ├── users/            # Phase 1
│   │   ├── workspaces/       # Phase 2
│   │   ├── pages/            # Phase 3 & 5
│   │   ├── blocks/           # Phase 4 & 5
│   │   ├── databases/        # Phase 6
│   │   ├── search/           # Phase 7
│   │   ├── comments/         # Phase 8
│   │   ├── attachments/      # Phase 5 & 9
│   │   └── notifications/    # Phase 8 & 9
│   ├── app.ts                # Express app factory (separates app creation from port binding for Supertest)
│   └── server.ts             # Process startup, graceful shutdown (SIGTERM/SIGINT), Socket.IO attachment
└── tests/
    ├── unit/
    └── integration/
```

---

## 3. Standard API Response Envelope

Every endpoint under `/api/v1` returns a predictable JSON contract:

### Success Response
```json
{
  "success": true,
  "data": { "id": "..." },
  "message": "Operation successful",
  "meta": {
    "requestId": "req_01J..."
  }
}
```

### Error Response
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request payload",
    "details": [
      { "field": "email", "message": "Invalid email address" }
    ]
  },
  "meta": {
    "requestId": "req_01J..."
  }
}
```

---

## 4. Centralized Error Handling

Controllers never catch-and-format raw `500` responses ad hoc. Instead:
1. Services throw `AppError` subclasses (`NotFoundError`, `ForbiddenError`, `ConflictError`, `ValidationError`).
2. Express routes forward async errors to `errorHandler` middleware.
3. `errorHandler` translates:
   - `AppError` -> its explicit HTTP status and error code.
   - `ZodError` -> `400 VALIDATION_ERROR` with sanitized field errors.
   - Prisma unique constraint (`P2002`) -> `409 CONFLICT`.
   - Prisma missing record (`P2025`) -> `404 NOT_FOUND`.
   - Unexpected errors -> `500 INTERNAL_ERROR` (full stack logged internally, generic safe message returned to client in production).
