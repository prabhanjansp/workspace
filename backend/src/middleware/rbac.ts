import type { PrismaClient, WorkspaceRole } from '@prisma/client';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { z } from 'zod';
import {
  ForbiddenError,
  ServiceUnavailableError,
  UnauthorizedError,
  ValidationError,
} from '../shared/errors/AppError.js';
import { hasMinimumRole } from '../shared/security/permissions.js';

const uuidSchema = z.string().uuid();

/**
 * Verifies workspace membership and minimum role independently on every protected route.
 * Returns 403 Forbidden for both non-members and under-privileged members so private
 * workspace IDs cannot be enumerated.
 */
export function createRequireWorkspaceRole(
  getPrisma: () => PrismaClient | null,
  minimumRole: WorkspaceRole,
): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }

      const rawWorkspaceId = req.params.workspaceId;
      const parsedId = uuidSchema.safeParse(rawWorkspaceId);
      if (!parsedId.success) {
        throw new ValidationError('Invalid workspace identifier');
      }

      const prisma = getPrisma();
      if (!prisma) {
        throw new ServiceUnavailableError('Database connection is required');
      }

      const membership = await prisma.workspaceMember.findUnique({
        where: {
          workspaceId_userId: {
            workspaceId: parsedId.data,
            userId: req.user.id,
          },
        },
      });

      if (!membership) {
        throw new ForbiddenError('You do not have access to this workspace');
      }

      if (!hasMinimumRole(membership.role, minimumRole)) {
        throw new ForbiddenError('Insufficient permissions in this workspace');
      }

      req.workspaceId = parsedId.data;
      req.workspaceRole = membership.role;
      next();
    } catch (error) {
      next(error);
    }
  };
}
