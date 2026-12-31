# Security Policy

## Supported Versions
WorkSpace is actively developed across phased milestones starting at `v0.1.0`.

## Reporting a Vulnerability
If you discover a security vulnerability (authentication bypass, IDOR, XSS, SQL injection, CSRF, or exposed secret):
1. **Do not** open a public GitHub issue with exploit details.
2. Report privately via GitHub Security Advisories or contact the repository maintainer directly.
3. Include reproduction steps, affected endpoints/components, and potential impact.

## Core Security Invariants
- Never commit `.env` files, API keys, or session secrets.
- Every backend endpoint must enforce authentication and workspace/page authorization independently of the frontend UI.
- Passwords must use Argon2id; session tokens must be stored as SHA-256 hashes and delivered in `HttpOnly`, `SameSite=Lax` cookies.
