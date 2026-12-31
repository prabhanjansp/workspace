# WorkSpace — Authentication & Authorization Design

**Version:** 1.0.0  
**Last Updated:** 2026-12-31

---

## 1. Authentication vs. Authorization

| Concept | Question Answered | Mechanism in WorkSpace |
| :--- | :--- | :--- |
| **Authentication (AuthN)** | *"Who are you?"* | Email + Argon2id password login -> Database-backed session token stored in an `HttpOnly` cookie |
| **Authorization (AuthZ)** | *"What are you allowed to do?"* | Backend RBAC (`OWNER`, `ADMIN`, `EDITOR`, `VIEWER`) + workspace membership + page visibility checks |

---

## 2. Session Architecture (Why Stateful Cookie Sessions Over Stateless JWTs)

1. **Immediate Revocation:** When a user logs out, resets their password, or revokes a stolen laptop session, deleting/revoking the row in PostgreSQL `sessions` immediately invalidates the cookie. Stateless JWTs remain valid until expiry unless paired with a blocklist (which recreates a session store anyway).
2. **XSS Protection:** Storing the session token in an `HttpOnly` cookie prevents JavaScript (`document.cookie`) from reading or exfiltrating the token during an XSS event.
3. **Token Hashing at Rest:** A 256-bit cryptographically random opaque token (`crypto.randomBytes(32)`) is sent in the cookie, while only its **SHA-256 hash** (`token_hash`) is stored in `sessions`. Even a read-only SQL leak of `sessions` cannot hijack active users.

### Cookie Attributes
```text
Name:     ws_session
HttpOnly: true            # Inaccessible to browser JavaScript
Secure:   true (in prod)  # Sent only over HTTPS
SameSite: Lax             # Mitigates cross-site POST/PATCH/DELETE CSRF
Path:     /
Max-Age:  7 days (604800s)
```

---

## 3. Password Security

- **Hashing Algorithm:** Argon2id (memory-hard, GPU/ASIC-resistant; configured with safe OWASP parameters, e.g., 19 MiB memory, 2 iterations, 1 parallelism).
- **Reset Flow:** Password reset generates a single-use random token (`token_hash` + `expires_at` = 15 minutes). Consuming it updates `password_hash` and revokes all existing user sessions inside one database transaction.

---

## 4. CSRF Defense-in-Depth

Because cookies are automatically attached by browsers on matching origin requests:
1. `SameSite=Lax` blocks cross-site state-changing form posts and XHR/fetch requests from third-party domains.
2. Strict CORS allowlist (`credentials: true`, explicit `CORS_ORIGIN`, never `*`).
3. Origin / Custom Header Verification on mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`): validate `Origin` / `Referer` matches allowed app origin and require `X-Requested-With` or double-submit CSRF token on sensitive endpoints.

---

## 5. Role-Based Access Control (RBAC) Matrix

| Action | `OWNER` | `ADMIN` | `EDITOR` | `VIEWER` |
| :--- | :---: | :---: | :---: | :---: |
| View pages & databases | Yes | Yes | Yes | Yes |
| Add comments | Yes | Yes | Yes | Yes |
| Create / edit / archive pages & blocks | Yes | Yes | Yes | No |
| Upload attachments | Yes | Yes | Yes | No |
| Invite / remove Editors & Viewers | Yes | Yes | No | No |
| Manage workspace settings & Admins | Yes | Limited | No | No |
| Delete workspace / transfer ownership | Yes | No | No | No |

**Non-negotiable rule:** Frontend UI hides buttons for Viewers, *and* backend middleware independently queries `workspace_members` (plus page-level overrides in Phase 8) before performing every read or write.
