# Phase 1 Learning Guide — Authentication, Cookies, Argon2id & Session Security

This guide covers the core engineering concepts implemented in **Phase 1**.

---

## Concept 1: Cookie-Based Stateful Sessions vs. Stateless JWTs

1. **Concept Introduction:** Authentication establishes *who* makes each HTTP request. WorkSpace generates a random 256-bit token, gives the raw token to the browser inside an `HttpOnly` cookie, and stores only its SHA-256 `token_hash` in PostgreSQL `sessions`.
2. **Why It Exists:** Storing tokens in `localStorage` exposes them to any XSS script. Pure stateless JWTs cannot be revoked instantly when a user clicks "Log out" or resets a compromised password.
3. **Internal Working:** Every protected route passes through `createRequireAuth(getPrisma)` (`backend/src/middleware/auth.ts`), which hashes `req.cookies.ws_session`, checks `revoked_at IS NULL AND expires_at > NOW()`, attaches `req.user`, and passes control forward.
4. **Diagram:** See `docs/diagrams/05-authentication-sequence.mmd`.
5. **Real-World Example:** Logging in on a laptop and a tablet creates two distinct rows in `sessions`. In `/settings`, clicking **Revoke** on the tablet marks only that row's `revoked_at`, immediately locking out the tablet without interrupting the laptop.
6. **Code Implementation:** `backend/src/shared/security/crypto.ts`, `backend/src/modules/auth/auth.service.ts`, and `backend/src/middleware/auth.ts`.
7. **Testing:** `backend/tests/integration/auth.routes.test.ts` and `e2e/auth.spec.ts`.
8. **Common Mistakes:**
   - Returning `passwordHash` or `tokenHash` in API responses (`toUserDto()` prevents this).
   - Forgetting to scope `DELETE /sessions/:id` by `userId` (causing an IDOR vulnerability).
   - Not wrapping password reset + session revocation inside `prisma.$transaction`.
   - Returning `"Email not found"` on login (enables user enumeration).
9. **Hands-On Exercise (Attempt Independently):**
   - **Objective:** Implement a **"Change Password"** authenticated endpoint (`POST /api/v1/auth/change-password`) for logged-in users.
   - **Requirements:** Require `currentPassword` and `newPassword`; verify `currentPassword` with Argon2id; inside one `prisma.$transaction`, update `passwordHash` and revoke all *other* sessions (`id !== req.sessionId`) while keeping the caller's current session active.
   - **Validation Criteria:** Wrong `currentPassword` returns `401`; other device cookies return `401` afterward; current device stays authenticated.
10. **Review Questions:**
    - Why must `confirmPasswordReset` wrap password update, token consumption, and session revocation inside `$transaction`?
    - Why does `requireOriginCheck` inspect `Origin` / `Referer` on `POST`, `PATCH`, and `DELETE`?
    - What happens if an attacker intercepts a database backup of `sessions` containing `token_hash`?
11. **Interview Prep:**
    - *Q: Why prefer Argon2id over bcrypt or SHA-256 for password storage?*  
      **A:** Argon2id resists both GPU brute-force (memory-hardness) and side-channel timing attacks (`Argon2i` + `Argon2d` hybrid), whereas SHA-256 is fast and trivial for GPUs to crack.
