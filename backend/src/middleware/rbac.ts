import type { PrismaClient, WorkspaceRole } from '@prisma/client';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { z } from 'zod';
import {
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
  UnauthorizedError,
  ValidationError,
} from '../shared/errors/AppError.js';
import { hasMinimumRole } from '../shared/security/permissions.js';

const uuidSchema = z.string().uuid();

async function assertWorkspaceRole(
  prisma: PrismaClient,
  workspaceId: string,
  userId: string,
  minimumRole: WorkspaceRole,
  forbiddenMessage: string,
): Promise<WorkspaceRole> {
  const membership = await prisma.workspaceMember.findUnique({
    where: {
      workspaceId_userId: {
        workspaceId,
        userId,
      },
    },
  });

  if (!membership || !hasMinimumRole(membership.role, minimumRole)) {
    throw new ForbiddenError(forbiddenMessage);
  }

  return membership.role;
}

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

      const parsedId = uuidSchema.safeParse(req.params.workspaceId);
      if (!parsedId.success) {
        throw new ValidationError('Invalid workspace identifier');
      }

      const prisma = getPrisma();
      if (!prisma) {
        throw new ServiceUnavailableError('Database connection is required');
      }

      const role = await assertWorkspaceRole(
        prisma,
        parsedId.data,
        req.user.id,
        minimumRole,
        'You do not have sufficient permissions in this workspace',
      );

      req.workspaceId = parsedId.data;
      req.workspaceRole = role;
      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Resolves a page to its parent workspace and independently enforces the caller's
 * membership and minimum role on every /pages/:pageId operation.
 */
export function createRequirePageRole(
  getPrisma: () => PrismaClient | null,
  minimumRole: WorkspaceRole,
): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }

      const parsedId = uuidSchema.safeParse(req.params.pageId);
      if (!parsedId.success) {
        throw new ValidationError('Invalid page identifier');
      }

      const prisma = getPrisma();
      if (!prisma) {
        throw new ServiceUnavailableError('Database connection is required');
      }

      const page = await prisma.page.findUnique({
        where: { id: parsedId.data },
        select: { id: true, workspaceId: true },
      });

      if (!page) {
        throw new NotFoundError('Page not found');
      }

      const role = await assertWorkspaceRole(
        prisma,
        page.workspaceId,
        req.user.id,
        minimumRole,
        'You do not have permission to access this page',
      );

      req.pageId = page.id;
      req.workspaceId = page.workspaceId;
      req.workspaceRole = role;
      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Resolves a block -> page -> workspace and enforces caller RBAC on /blocks/:blockId routes.
 */
export function createRequireBlockRole(
  getPrisma: () => PrismaClient | null,
  minimumRole: WorkspaceRole,
): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }

      const parsedId = uuidSchema.safeParse(req.params.blockId);
      if (!parsedId.success) {
        throw new ValidationError('Invalid block identifier');
      }

      const prisma = getPrisma();
      if (!prisma) {
        throw new ServiceUnavailableError('Database connection is required');
      }

      const block = await prisma.block.findUnique({
        where: { id: parsedId.data },
        select: {
          id: true,
          pageId: true,
          page: { select: { workspaceId: true } },
        },
      });

      if (!block) {
        throw new NotFoundError('Block not found');
      }

      const role = await assertWorkspaceRole(
        prisma,
        block.page.workspaceId,
        req.user.id,
        minimumRole,
        'You do not have permission to modify this block',
      );

      req.blockId = block.id;
      req.pageId = block.pageId;
      req.workspaceId = block.page.workspaceId;
      req.workspaceRole = role;
      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Resolves an attachment -> workspace and enforces caller RBAC on /attachments/:attachmentId routes.
 */
export function createRequireAttachmentRole(
  getPrisma: () => PrismaClient | null,
  minimumRole: WorkspaceRole,
): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }

      const parsedId = uuidSchema.safeParse(req.params.attachmentId);
      if (!parsedId.success) {
        throw new ValidationError('Invalid attachment identifier');
      }

      const prisma = getPrisma();
      if (!prisma) {
        throw new ServiceUnavailableError('Database connection is required');
      }

      const attachment = await prisma.attachment.findUnique({
        where: { id: parsedId.data },
        select: { id: true, workspaceId: true },
      });

      if (!attachment) {
        throw new NotFoundError('Attachment not found');
      }

      const role = await assertWorkspaceRole(
        prisma,
        attachment.workspaceId,
        req.user.id,
        minimumRole,
        'You do not have permission to access this attachment',
      );

      req.attachmentId = attachment.id;
      req.workspaceId = attachment.workspaceId;
      req.workspaceRole = role;
      next();
    } catch (error) {
      next(error);
    }
  };
}
