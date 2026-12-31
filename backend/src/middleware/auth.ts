import type { PrismaClient } from '@prisma/client';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { env } from '../config/env.js';
import { ServiceUnavailableError, UnauthorizedError } from '../shared/errors/AppError.js';
import { hashToken } from '../shared/security/crypto.js';

const FIVE_MINUTES_MS = 5 * 60 * 1000;

/**
 * Verifies the HttpOnly session cookie against PostgreSQL sessions and binds
 * req.user + req.sessionId for downstream handlers.
 */
export function createRequireAuth(getPrisma: () => PrismaClient | null): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const rawToken = req.cookies?.[env.SESSION_COOKIE_NAME] as string | undefined;
      if (!rawToken || typeof rawToken !== 'string') {
        throw new UnauthorizedError('Authentication required');
      }

      const prisma = getPrisma();
      if (!prisma) {
        throw new ServiceUnavailableError('Database connection is required for authentication');
      }

      const tokenHash = hashToken(rawToken);
      const session = await prisma.session.findUnique({
        where: { tokenHash },
        include: { user: true },
      });

      const now = new Date();
      if (!session || session.revokedAt !== null || session.expiresAt <= now) {
        throw new UnauthorizedError('Session is invalid or expired');
      }

      if (now.getTime() - session.lastActiveAt.getTime() > FIVE_MINUTES_MS) {
        await prisma.session.update({
          where: { id: session.id },
          data: { lastActiveAt: now },
        });
      }

      req.sessionId = session.id;
      req.user = {
        id: session.user.id,
        email: session.user.email,
        displayName: session.user.displayName,
        avatarUrl: session.user.avatarUrl,
        themePreference: session.user.themePreference,
        createdAt: session.user.createdAt,
        updatedAt: session.user.updatedAt,
      };
      next();
    } catch (error) {
      next(error);
    }
  };
}
