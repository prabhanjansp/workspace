import { Prisma, type PrismaClient } from '@prisma/client';
import { env } from '../../config/env.js';
import type { Mailer } from '../../shared/email/mailer.js';
import {
  ConflictError,
  NotFoundError,
  ServiceUnavailableError,
  UnauthorizedError,
} from '../../shared/errors/AppError.js';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  verifyDummyPassword,
  verifyPassword,
} from '../../shared/security/crypto.js';
import { toUserDto } from '../users/users.types.js';
import type { LoginInput, RegisterInput } from './auth.schema.js';
import type { AuthSessionResult, SessionMetadataInput, SessionSummaryDto } from './auth.types.js';

const RESET_TOKEN_TTL_MINUTES = 15;

export class AuthService {
  constructor(
    private readonly getPrisma: () => PrismaClient | null,
    private readonly mailer: Mailer,
  ) {}

  private requireDb(): PrismaClient {
    const prisma = this.getPrisma();
    if (!prisma) {
      throw new ServiceUnavailableError('Database connection is required for authentication');
    }
    return prisma;
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  private buildSessionExpiration(): Date {
    const ttlMs = env.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;
    return new Date(Date.now() + ttlMs);
  }

  async register(input: RegisterInput, meta: SessionMetadataInput): Promise<AuthSessionResult> {
    const prisma = this.requireDb();
    const email = this.normalizeEmail(input.email);

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    const passwordHash = await hashPassword(input.password);
    const rawSessionToken = generateOpaqueToken();
    const tokenHash = hashToken(rawSessionToken);
    const expiresAt = this.buildSessionExpiration();

    try {
      const user = await prisma.$transaction(async (tx) => {
        const createdUser = await tx.user.create({
          data: {
            email,
            passwordHash,
            displayName: input.displayName.trim(),
          },
        });

        await tx.session.create({
          data: {
            userId: createdUser.id,
            tokenHash,
            userAgent: meta.userAgent,
            ipAddress: meta.ipAddress,
            expiresAt,
          },
        });

        return createdUser;
      });

      return {
        user: toUserDto(user),
        rawSessionToken,
        expiresAt,
      };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictError('An account with this email already exists');
      }
      throw error;
    }
  }

  async login(input: LoginInput, meta: SessionMetadataInput): Promise<AuthSessionResult> {
    const prisma = this.requireDb();
    const email = this.normalizeEmail(input.email);

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      await verifyDummyPassword(input.password);
      throw new UnauthorizedError('Invalid email or password');
    }

    const validPassword = await verifyPassword(user.passwordHash, input.password);
    if (!validPassword) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const rawSessionToken = generateOpaqueToken();
    const tokenHash = hashToken(rawSessionToken);
    const expiresAt = this.buildSessionExpiration();

    await prisma.session.create({
      data: {
        userId: user.id,
        tokenHash,
        userAgent: meta.userAgent,
        ipAddress: meta.ipAddress,
        expiresAt,
      },
    });

    return {
      user: toUserDto(user),
      rawSessionToken,
      expiresAt,
    };
  }

  async logout(sessionId: string): Promise<void> {
    const prisma = this.requireDb();
    await prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async listSessions(userId: string, currentSessionId: string): Promise<SessionSummaryDto[]> {
    const prisma = this.requireDb();
    const now = new Date();
    const sessions = await prisma.session.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: { lastActiveAt: 'desc' },
    });

    return sessions.map((session) => ({
      id: session.id,
      userAgent: session.userAgent,
      ipAddress: session.ipAddress,
      isCurrent: session.id === currentSessionId,
      lastActiveAt: session.lastActiveAt.toISOString(),
      expiresAt: session.expiresAt.toISOString(),
      createdAt: session.createdAt.toISOString(),
    }));
  }

  async revokeSession(userId: string, targetSessionId: string): Promise<void> {
    const prisma = this.requireDb();
    const session = await prisma.session.findFirst({
      where: {
        id: targetSessionId,
        userId,
        revokedAt: null,
      },
    });

    if (!session) {
      throw new NotFoundError('Active session not found');
    }

    await prisma.session.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });
  }

  async revokeOtherSessions(userId: string, currentSessionId: string): Promise<number> {
    const prisma = this.requireDb();
    const result = await prisma.session.updateMany({
      where: {
        userId,
        id: { not: currentSessionId },
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
    return result.count;
  }

  async requestPasswordReset(emailInput: string): Promise<void> {
    const prisma = this.requireDb();
    const email = this.normalizeEmail(emailInput);
    const user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      return;
    }

    const rawToken = generateOpaqueToken();
    const tokenHash = hashToken(rawToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + RESET_TOKEN_TTL_MINUTES * 60 * 1000);

    await prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: now },
      });

      await tx.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });
    });

    const resetUrl = `${env.APP_BASE_URL}/reset-password?token=${encodeURIComponent(rawToken)}`;
    await this.mailer.sendPasswordResetEmail({
      to: user.email,
      displayName: user.displayName,
      resetUrl,
      expiresMinutes: RESET_TOKEN_TTL_MINUTES,
    });
  }

  async confirmPasswordReset(rawToken: string, newPassword: string): Promise<void> {
    const prisma = this.requireDb();
    const tokenHash = hashToken(rawToken.trim());
    const now = new Date();

    const resetRecord = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });

    if (!resetRecord || resetRecord.usedAt !== null || resetRecord.expiresAt <= now) {
      throw new UnauthorizedError('Password reset token is invalid or expired');
    }

    const newPasswordHash = await hashPassword(newPassword);

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: resetRecord.userId },
        data: { passwordHash: newPasswordHash },
      });

      await tx.passwordResetToken.updateMany({
        where: { userId: resetRecord.userId, usedAt: null },
        data: { usedAt: now },
      });

      await tx.session.updateMany({
        where: { userId: resetRecord.userId, revokedAt: null },
        data: { revokedAt: now },
      });
    });
  }
}
