import type { PageVisibility, PrismaClient, WorkspaceRole } from '@prisma/client';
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
 * Pure filter for workspace page trees and search results honoring RESTRICTED page ACLs.
 */
export function canUserAccessPage(
  page: { id: string; visibility: PageVisibility; createdById: string | null },
  userId: string,
  workspaceRole: WorkspaceRole,
  explicitlyPermittedPageIds: ReadonlySet<string>,
): boolean {
  if (page.visibility !== 'RESTRICTED') {
    return true;
  }
  if (workspaceRole === 'OWNER' || page.createdById === userId) {
    return true;
  }
  return explicitlyPermittedPageIds.has(page.id);
}

/**
 * Evaluates workspace membership paired with optional RESTRICTED page ACL overrides.
 */
export async function assertPageRole(
  prisma: PrismaClient,
  page: { id: string; workspaceId: string; visibility: PageVisibility; createdById: string | null },
  userId: string,
  minimumRole: WorkspaceRole,
  forbiddenMessage: string,
): Promise<WorkspaceRole> {
  const membership = await prisma.workspaceMember.findUnique({
    where: {
      workspaceId_userId: {
        workspaceId: page.workspaceId,
        userId,
      },
    },
  });

  if (!membership) {
    throw new ForbiddenError(forbiddenMessage);
  }

  let effectiveRole: WorkspaceRole = membership.role;

  if (page.visibility === 'RESTRICTED' && membership.role !== 'OWNER') {
    if (page.createdById === userId) {
      effectiveRole = hasMinimumRole(membership.role, 'ADMIN') ? membership.role : 'ADMIN';
    } else {
      const explicitPerm = await prisma.pagePermission.findUnique({
        where: {
          pageId_userId: {
            pageId: page.id,
            userId,
          },
        },
        select: { role: true },
      });
      if (!explicitPerm) {
        throw new ForbiddenError('This page is restricted to invited collaborators');
      }
      effectiveRole = explicitPerm.role;
    }
  } else if (page.visibility !== 'RESTRICTED') {
    const explicitPerm = await prisma.pagePermission.findUnique({
      where: {
        pageId_userId: {
          pageId: page.id,
          userId,
        },
      },
      select: { role: true },
    });
    if (explicitPerm && hasMinimumRole(explicitPerm.role, effectiveRole)) {
      effectiveRole = explicitPerm.role;
    }
  }

  if (!hasMinimumRole(effectiveRole, minimumRole)) {
    throw new ForbiddenError(forbiddenMessage);
  }

  return effectiveRole;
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
        select: { id: true, workspaceId: true, visibility: true, createdById: true },
      });

      if (!page) {
        throw new NotFoundError('Page not found');
      }

      const role = await assertPageRole(
        prisma,
        page,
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
          page: {
            select: { id: true, workspaceId: true, visibility: true, createdById: true },
          },
        },
      });

      if (!block) {
        throw new NotFoundError('Block not found');
      }

      const role = await assertPageRole(
        prisma,
        block.page,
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

function createRequireEntityWorkspaceRole<TContext extends { workspaceId: string }>(
  getPrisma: () => PrismaClient | null,
  minimumRole: WorkspaceRole,
  options: {
    paramKey: 'databaseId' | 'propertyId' | 'rowId';
    invalidIdMessage: string;
    notFoundMessage: string;
    forbiddenMessage: string;
    lookup: (prisma: PrismaClient, id: string) => Promise<TContext | null>;
    attach: (req: Request, entity: TContext) => void;
  },
): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }

      const parsedId = uuidSchema.safeParse(req.params[options.paramKey]);
      if (!parsedId.success) {
        throw new ValidationError(options.invalidIdMessage);
      }

      const prisma = getPrisma();
      if (!prisma) {
        throw new ServiceUnavailableError('Database connection is required');
      }

      const entity = await options.lookup(prisma, parsedId.data);
      if (!entity) {
        throw new NotFoundError(options.notFoundMessage);
      }

      const role = await assertWorkspaceRole(
        prisma,
        entity.workspaceId,
        req.user.id,
        minimumRole,
        options.forbiddenMessage,
      );

      options.attach(req, entity);
      req.workspaceId = entity.workspaceId;
      req.workspaceRole = role;
      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Resolves a database -> workspace and enforces caller RBAC on /databases/:databaseId routes.
 */
export function createRequireDatabaseRole(
  getPrisma: () => PrismaClient | null,
  minimumRole: WorkspaceRole,
): RequestHandler {
  return createRequireEntityWorkspaceRole(getPrisma, minimumRole, {
    paramKey: 'databaseId',
    invalidIdMessage: 'Invalid database identifier',
    notFoundMessage: 'Database not found',
    forbiddenMessage: 'You do not have permission to access this database',
    lookup: (prisma, id) =>
      prisma.database.findUnique({
        where: { id },
        select: { id: true, workspaceId: true },
      }),
    attach: (req, db) => {
      req.databaseId = db.id;
    },
  });
}

/**
 * Resolves a database property -> database -> workspace and enforces caller RBAC.
 */
export function createRequireDatabasePropertyRole(
  getPrisma: () => PrismaClient | null,
  minimumRole: WorkspaceRole,
): RequestHandler {
  return createRequireEntityWorkspaceRole(getPrisma, minimumRole, {
    paramKey: 'propertyId',
    invalidIdMessage: 'Invalid property identifier',
    notFoundMessage: 'Database property not found',
    forbiddenMessage: 'You do not have permission to modify this database property',
    lookup: async (prisma, id) => {
      const prop = await prisma.databaseProperty.findUnique({
        where: { id },
        select: {
          id: true,
          databaseId: true,
          database: { select: { workspaceId: true } },
        },
      });
      if (!prop) return null;
      return { id: prop.id, databaseId: prop.databaseId, workspaceId: prop.database.workspaceId };
    },
    attach: (req, prop) => {
      req.propertyId = prop.id;
      req.databaseId = prop.databaseId;
    },
  });
}

/**
 * Resolves a database row -> database -> workspace and enforces caller RBAC.
 */
export function createRequireDatabaseRowRole(
  getPrisma: () => PrismaClient | null,
  minimumRole: WorkspaceRole,
): RequestHandler {
  return createRequireEntityWorkspaceRole(getPrisma, minimumRole, {
    paramKey: 'rowId',
    invalidIdMessage: 'Invalid row identifier',
    notFoundMessage: 'Database row not found',
    forbiddenMessage: 'You do not have permission to modify this database row',
    lookup: async (prisma, id) => {
      const row = await prisma.databaseRow.findUnique({
        where: { id },
        select: {
          id: true,
          databaseId: true,
          database: { select: { workspaceId: true } },
        },
      });
      if (!row) return null;
      return { id: row.id, databaseId: row.databaseId, workspaceId: row.database.workspaceId };
    },
    attach: (req, row) => {
      req.rowId = row.id;
      req.databaseId = row.databaseId;
    },
  });
}

/**
 * Resolves a comment -> page -> workspace and enforces caller page RBAC.
 */
export function createRequireCommentRole(
  getPrisma: () => PrismaClient | null,
  minimumRole: WorkspaceRole,
): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }

      const parsedId = uuidSchema.safeParse(req.params.commentId);
      if (!parsedId.success) {
        throw new ValidationError('Invalid comment identifier');
      }

      const prisma = getPrisma();
      if (!prisma) {
        throw new ServiceUnavailableError('Database connection is required');
      }

      const comment = await prisma.comment.findUnique({
        where: { id: parsedId.data },
        select: {
          id: true,
          pageId: true,
          page: {
            select: { id: true, workspaceId: true, visibility: true, createdById: true },
          },
        },
      });

      if (!comment) {
        throw new NotFoundError('Comment not found');
      }

      const role = await assertPageRole(
        prisma,
        comment.page,
        req.user.id,
        minimumRole,
        'You do not have permission to access this comment',
      );

      req.commentId = comment.id;
      req.pageId = comment.pageId;
      req.workspaceId = comment.page.workspaceId;
      req.workspaceRole = role;
      next();
    } catch (error) {
      next(error);
    }
  };
}
