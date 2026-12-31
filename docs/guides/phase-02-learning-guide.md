# Phase 2 Learning Guide — Multi-Tenancy, RBAC & Atomic Transactions

This guide covers the core concepts implemented in **Phase 2**.

---

## Concept 1: Role-Based Access Control (RBAC) & Multi-Tenant Isolation

1. **Concept Introduction:** Multi-tenancy means one WorkSpace application serves thousands of isolated teams safely inside one shared database. **RBAC** maps each user inside each workspace to a role (`OWNER`, `ADMIN`, `EDITOR`, `VIEWER`) governing what actions they can perform.
2. **Why It Exists:** Storing `role` on the `users` table doesn't work—Ada might be an `OWNER` in her personal workspace and a `VIEWER` in a client's workspace. That's why `workspace_members` is a join table keyed by `(workspace_id, user_id)`.
3. **Internal Working:** Every workspace route stacks two middleware checks:
   - `requireAuth` -> establishes *who* the caller is (`req.user`).
   - `createRequireWorkspaceRole(getPrisma, 'ADMIN')` -> verifies `(workspaceId, req.user.id)` exists in `workspace_members` and `ROLE_RANK[member.role] >= ROLE_RANK['ADMIN']`.
4. **Real-World Example:** Even if our React UI hides the **Delete Workspace** button for an `ADMIN`, a curious user can send `DELETE /api/v1/workspaces/<id>` via `curl`. Our backend middleware enforces `requireOwner` independently and returns `403 Forbidden`.
5. **Code Implementation:** `backend/src/shared/security/permissions.ts`, `backend/src/middleware/rbac.ts`, and `backend/src/modules/workspaces/workspaces.service.ts`.
6. **Common Mistakes:**
   - Trusting client-side role checks or hiding buttons without backend middleware.
   - Allowing `ADMIN` to demote an `OWNER` or promote themselves to `OWNER`.
   - Allowing the last `OWNER` to leave or downgrade, stranding a workspace without an owner.
   - Letting any authenticated user accept an invitation token without checking `invitation.email === req.user.email`.
7. **Hands-On Exercise (Attempt Independently):**
   - **Objective:** Add a **`GET /api/v1/workspaces/:workspaceId/activity`** endpoint returning the 20 most recent `activity_logs` entries for the workspace (with actor `displayName`).
   - **Requirements:** Enforce `VIEWER+` RBAC, support `?limit=` bounded between `1` and `50`, and verify via Supertest that outsiders receive `403`.
8. **Review Questions:**
   - Why return `403 Forbidden` (instead of `404 Not Found`) for both non-members and under-privileged members on `/workspaces/:workspaceId`?
   - Why must `createWorkspace` insert `workspaces`, `workspace_members`, and `activity_logs` inside `prisma.$transaction`?
   - Why do we store `activeWorkspaceId` in Zustand while keeping the workspace list in TanStack Query?
