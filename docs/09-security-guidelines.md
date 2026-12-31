# WorkSpace — Application Security Guidelines

**Version:** 1.0.0  
**Last Updated:** 2026-12-31

Every security control below follows the 6-part model: **What it is**, **How it happens**, **Real-world WorkSpace example**, **Conceptual exploitation**, **How to prevent it**, and **How to test it**.

---

## 1. Password Hashing
1. **Vulnerability:** Storing plaintext or fast-hashed (MD5/SHA-256) passwords.
2. **How it happens:** Developers store `req.body.password` directly or use fast cryptographic digests without memory-hard slow derivation and unique per-user salts.
3. **WorkSpace Example:** A database backup of `users` is leaked; attackers crack weak passwords offline with GPUs.
4. **Conceptual Exploit:** GPU rigs compute billions of unsalted SHA-256 hashes/sec against leaked credential dumps.
5. **Prevention:** Use **Argon2id** with unique per-user cryptographic salts (`19 MiB` RAM, `2` iterations) and never log passwords.
6. **How to Test:** Unit-test that stored `password_hash` begins with `$argon2id$`, differs across identical passwords, and rejects wrong passwords in integration tests.

## 2. Secure Authentication & Session Management
1. **Vulnerability:** Weak session tokens, missing expiration, or token exposure in `localStorage`.
2. **How it happens:** Tokens stored in JS-accessible `localStorage` or predictable sequential IDs.
3. **WorkSpace Example:** An attacker injects a script or reads predictable session IDs to impersonate a workspace owner.
4. **Conceptual Exploit:** XSS reads `localStorage.getItem('token')` and sends it to an attacker endpoint.
5. **Prevention:** Generate 32-byte `crypto.randomBytes` opaque tokens, store only `SHA-256(token)` in `sessions`, set `HttpOnly`, `Secure`, `SameSite=Lax` cookies, enforce `expires_at`, and revoke all sessions on password reset.
6. **How to Test:** Inspect `Set-Cookie` headers in Supertest; verify expired or revoked sessions return `401`.

## 3. CSRF (Cross-Site Request Forgery)
1. **Vulnerability:** Malicious external site tricks an authenticated user's browser into sending state-changing requests with their session cookie.
2. **How it happens:** Browsers automatically attach cookies on cross-site requests when `SameSite=None` or via plain HTML forms.
3. **WorkSpace Example:** An attacker site submits a hidden `<form>` to `POST /api/v1/workspaces/:id/invitations` adding the attacker as `ADMIN`.
4. **Conceptual Exploit:** User visits attacker link while logged into WorkSpace; browser automatically attaches `ws_session` cookie.
5. **Prevention:** `SameSite=Lax` cookies + strict `Origin`/`Referer` check on mutating routes + JSON `Content-Type` enforcement + CSRF header validation.
6. **How to Test:** Send a Supertest `POST` with a mismatched `Origin: https://evil.example` and verify `403`.

## 4. XSS (Cross-Site Scripting)
1. **Vulnerability:** Untrusted user content rendered as executable HTML/JS in another user's browser.
2. **How it happens:** Using `dangerouslySetInnerHTML`, unsanitized `javascript:` link URLs in Tiptap marks, or rendering user SVG uploads inline.
3. **WorkSpace Example:** A malicious editor inserts a bookmark or link block with `href="javascript:fetch(...)"`.
4. **Conceptual Exploit:** Victim clicks the link or views the page, executing attacker JavaScript inside the WorkSpace origin.
5. **Prevention:** React auto-escapes JSX; Tiptap validates schema nodes/marks; strictly allow only `http:`, `https:`, `mailto:` protocols in links; serve user uploads from isolated object-storage domain with `Content-Disposition: attachment` for non-images; enforce strict `Content-Security-Policy` via `helmet`.
6. **How to Test:** Integration & Playwright tests inserting `<script>alert(1)</script>` and `javascript:alert(1)` into page titles, links, and comments.

## 5. SQL Injection
1. **Vulnerability:** Untrusted input concatenated into raw SQL strings.
2. **How it happens:** ``db.$queryRawUnsafe(`SELECT * FROM pages WHERE title = '${q}'`)``.
3. **WorkSpace Example:** Search query `q=' OR 1=1 --` leaks private workspace pages.
4. **Conceptual Exploit:** Attacker terminates string literal and injects `UNION SELECT` against `users` or `sessions`.
5. **Prevention:** Use Prisma typed queries and tagged template parameterized raw queries (`Prisma.sql` / `$queryRaw` — never `$queryRawUnsafe`).
6. **How to Test:** Integration test passing SQL metacharacters (`'; DROP TABLE pages; --`) to `/search` and verifying safe literal handling.

## 6. Input Validation
1. **Vulnerability:** Accepting malformed types, unexpected fields (mass assignment), or oversized payloads.
2. **How it happens:** Passing `req.body` directly into `prisma.user.update({ data: req.body })`.
3. **WorkSpace Example:** User sends `{ "role": "OWNER" }` in profile update or invitation acceptance.
4. **Conceptual Exploit:** Mass-assignment escalates privileges or crashes downstream logic with unexpected types.
5. **Prevention:** Validate `body`, `params`, and `query` with strict `Zod` schemas (`z.object(...).strict()` or explicit field picking) and enforce Express `json({ limit: '1mb' })`.
6. **How to Test:** Unit/integration tests sending invalid UUIDs, extra privilege fields, and oversized payloads expecting `400 VALIDATION_ERROR`.

## 7. Authorization & RBAC (IDOR Prevention)
1. **Vulnerability:** Broken Object Level Authorization (BOLA / IDOR)—authenticating the user but failing to verify they own or belong to the requested workspace/page.
2. **How it happens:** Route fetches `prisma.page.findUnique({ where: { id: req.params.pageId } })` without checking `workspace_members` for `req.user.id`.
3. **WorkSpace Example:** Authenticated User A guesses or enumerates User B's `pageId` UUID and reads or edits private documents.
4. **Conceptual Exploit:** Attacker swaps `workspaceId` or `pageId` in `GET`/`PATCH`/`DELETE` requests.
5. **Prevention:** Every service/middleware lookup scopes queries by verified membership (`workspaceId` + `userId`) and checks minimum role (`VIEWER`, `EDITOR`, `ADMIN`, `OWNER`). Never trust client-supplied `userId` or `role`.
6. **How to Test:** Mandatory cross-tenant & lower-role integration tests in every module (`User B` trying to access `User A`'s page returns `403` or `404`).

## 8. CORS, Rate Limiting & Secure Headers
- **CORS:** Never use `origin: '*'` with `credentials: true`; validate against configured `CORS_ORIGIN`.
- **Rate Limiting:** Strict limits on `/auth/login`, `/auth/register`, `/auth/password-reset/*` to stop credential stuffing and brute force.
- **Secure Headers:** `helmet()` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Strict-Transport-Security`, and `Content-Security-Policy`.
- **Test:** Check response headers and exceed rate-limit threshold in integration tests expecting `429 RATE_LIMITED`.

## 9. File Upload Validation
- **Vulnerability:** Uploading malware, HTML/SVG XSS payloads, or path-traversal filenames (`../../etc/passwd`).
- **Prevention:** Validate MIME allowlist (`image/png`, `image/jpeg`, `image/webp`, `application/pdf`), enforce max file size (`10 MB`), generate random UUID S3 keys (never use user filenames as keys), verify magic bytes/content-type on presign & confirm, serve with safe headers.

## 10. Secrets, DB Access & Audit Logging
- **Secrets:** Stored in `.env` (gitignored) locally and platform secret vaults in production; Zod-validated at boot so missing secrets fail fast.
- **Database Least Privilege:** Application DB user has `SELECT/INSERT/UPDATE/DELETE` on app schema only (no superuser).
- **Audit Logging:** Security-relevant events (login failure spikes, role changes, workspace deletions, page permission changes) write structured logs + `activity_logs` without leaking tokens or passwords.

---

## 11. Phase 10 Hardening Controls Matrix (Implemented)

| Control | Implementation Location | Verification |
| :--- | :--- | :--- |
| Explicit CSP (`default-src 'self'`), `X-Frame-Options: DENY`, `Referrer-Policy`, `HSTS` | `createHelmetMiddleware` in [security.ts](../../backend/src/middleware/security.ts) | Verified in [securityPerformance.routes.test.ts](../../backend/tests/integration/securityPerformance.routes.test.ts) |
| `Permissions-Policy` & `Cache-Control: no-store` on `/auth`, `/users`, `/notifications`, `/share` | [security.ts](../../backend/src/middleware/security.ts), [app.ts](../../backend/src/app.ts) | Verified via live HTTP response header assertions |
| `Sec-Fetch-Site: cross-site` + Origin/Referer CSRF defense | [csrf.ts](../../backend/src/middleware/csrf.ts) | Tested in [csrf.test.ts](../../backend/tests/unit/csrf.test.ts) & [securityHardening.test.ts](../../backend/tests/unit/securityHardening.test.ts) |
| Prototype-pollution key (`__proto__`/`constructor`/`prototype`) & JSON depth guard (`<= 40`) | `inspectJsonPayloadSafety` in [security.ts](../../backend/src/middleware/security.ts) | Tested in unit + integration suites (`400 VALIDATION_ERROR`) |
| Route-scoped rate limiters (`api`, `auth`, `search`, `upload`) + `TRUST_PROXY` | [rateLimit.ts](../../backend/src/middleware/rateLimit.ts) & [env.ts](../../backend/src/config/env.ts) | `429 RATE_LIMITED` verified cleanly via `createRateLimiter` |
| Production `SESSION_SECRET` placeholder rejection at startup | `loadEnv` in [env.ts](../../backend/src/config/env.ts) | Unit tested against placeholder secrets in `production` |
