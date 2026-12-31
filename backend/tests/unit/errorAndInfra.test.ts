import { Prisma } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ZodError, z } from 'zod';
import { errorHandler } from '../../src/middleware/errorHandler.js';
import { HealthService } from '../../src/modules/health/health.service.js';
import { createPageSchema } from '../../src/modules/pages/pages.schema.js';
import { createDefaultMailer, LoggingMailer, SmtpMailer } from '../../src/shared/email/mailer.js';
import { ValidationError } from '../../src/shared/errors/AppError.js';
import { verifyDummyPassword } from '../../src/shared/security/crypto.js';

const { sendMailMock, s3SendMock, getSignedUrlMock } = vi.hoisted(() => ({
  sendMailMock: vi.fn(async () => ({ messageId: 'msg-1' })),
  s3SendMock: vi.fn(async () => ({})),
  getSignedUrlMock: vi.fn(async () => 'https://minio.local/signed-url'),
}));

vi.mock('nodemailer', () => ({
  default: {
    createTransport: vi.fn(() => ({
      sendMail: sendMailMock,
    })),
  },
}));

vi.mock('@aws-sdk/client-s3', () => {
  class MockCommand {
    readonly input: unknown;
    constructor(input: unknown) {
      this.input = input;
    }
  }
  class MockS3Client {
    send = s3SendMock;
  }
  return {
    S3Client: MockS3Client,
    HeadBucketCommand: MockCommand,
    CreateBucketCommand: MockCommand,
    PutObjectCommand: MockCommand,
    GetObjectCommand: MockCommand,
    HeadObjectCommand: MockCommand,
    DeleteObjectCommand: MockCommand,
  };
});

vi.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: getSignedUrlMock,
}));

function createMockRes() {
  let statusCode = 200;
  let jsonBody: unknown = null;
  const res = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      jsonBody = payload;
      return res;
    },
  } as unknown as Response;

  return {
    res,
    getStatus: () => statusCode,
    getBody: () => jsonBody as Record<string, unknown>,
  };
}

describe('Phase 11 Error Handler, Health, Mailer, Storage & Schema Edge Cases (Unit)', () => {
  beforeEach(() => {
    sendMailMock.mockClear();
    s3SendMock.mockReset();
    s3SendMock.mockResolvedValue({});
    getSignedUrlMock.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('formats AppError, ZodError, Prisma P2002/P2025, and unknown 500 errors consistently', () => {
    const req = { requestId: 'req-123', method: 'POST', originalUrl: '/api/v1/pages' } as Request;
    const next = vi.fn() as unknown as NextFunction;

    const appRes = createMockRes();
    errorHandler(
      new ValidationError('Invalid input', [{ field: 'title', message: 'Required' }]),
      req,
      appRes.res,
      next,
    );
    expect(appRes.getStatus()).toBe(400);
    expect(appRes.getBody()).toMatchObject({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid input',
        details: [{ field: 'title', message: 'Required' }],
      },
      meta: { requestId: 'req-123' },
    });

    const parsed = z.string().min(3).safeParse('x');
    expect(parsed.success).toBe(false);
    const zodRes = createMockRes();
    errorHandler(parsed.error as ZodError, req, zodRes.res, next);
    expect(zodRes.getStatus()).toBe(400);
    expect(zodRes.getBody().error).toMatchObject({ code: 'VALIDATION_ERROR' });

    const p2002 = new Prisma.PrismaClientKnownRequestError('Unique violation', {
      code: 'P2002',
      clientVersion: '6.12.0',
    });
    const dupRes = createMockRes();
    errorHandler(p2002, req, dupRes.res, next);
    expect(dupRes.getStatus()).toBe(409);

    const p2025 = new Prisma.PrismaClientKnownRequestError('Missing row', {
      code: 'P2025',
      clientVersion: '6.12.0',
    });
    const notFoundRes = createMockRes();
    errorHandler(p2025, req, notFoundRes.res, next);
    expect(notFoundRes.getStatus()).toBe(404);

    const unknownRes = createMockRes();
    errorHandler('non-error-throw', req, unknownRes.res, next);
    expect(unknownRes.getStatus()).toBe(500);
    expect(unknownRes.getBody().error).toMatchObject({
      code: 'INTERNAL_ERROR',
      message: 'An unexpected internal error occurred.',
    });
  });

  it('exercises SmtpMailer, LoggingMailer, HealthService degraded status, and dummy Argon2 mitigation', async () => {
    const smtp = new SmtpMailer();
    await smtp.sendPasswordResetEmail({
      to: 'user@workspace.dev',
      displayName: 'Test User',
      resetUrl: 'http://localhost:5173/reset-password?token=abc',
      expiresMinutes: 30,
    });
    await smtp.sendWorkspaceInvitationEmail({
      to: 'invitee@workspace.dev',
      inviterName: 'Alice',
      workspaceName: 'Ops',
      role: 'EDITOR',
      inviteUrl: 'http://localhost:5173/invite/tok',
      expiresDays: 7,
    });
    expect(sendMailMock).toHaveBeenCalledTimes(2);

    const loggingMailer = createDefaultMailer();
    expect(loggingMailer).toBeInstanceOf(LoggingMailer);
    await loggingMailer.sendPasswordResetEmail({
      to: 'a@b.com',
      displayName: 'A',
      resetUrl: 'http://localhost/reset',
      expiresMinutes: 15,
    });
    await loggingMailer.sendWorkspaceInvitationEmail({
      to: 'a@b.com',
      inviterName: 'B',
      workspaceName: 'C',
      role: 'VIEWER',
      inviteUrl: 'http://localhost/invite',
      expiresDays: 7,
    });

    const degradedHealth = await new HealthService(async () => ({
      status: 'disconnected',
      latencyMs: null,
    })).getHealth();
    expect(degradedHealth.statusCode).toBe(503);
    expect(degradedHealth.payload.status).toBe('degraded');

    await expect(verifyDummyPassword('any-password')).resolves.toBeUndefined();
  });

  it('validates preset and HTTPS cover URLs and exercises S3StorageService methods', async () => {
    expect(createPageSchema.parse({ title: 'Home', coverUrl: 'preset:indigo-grid' })).toMatchObject({
      title: 'Home',
    });
    expect(createPageSchema.parse({ coverUrl: 'https://cdn.example.com/banner.png' })).toBeTruthy();
    expect(() => createPageSchema.parse({ coverUrl: 'javascript:alert(1)' })).toThrow();

    const { env } = await import('../../src/config/env.js');
    const prevEndpoint = env.S3_ENDPOINT;
    const prevKey = env.S3_ACCESS_KEY_ID;
    const prevSecret = env.S3_SECRET_ACCESS_KEY;

    try {
      const { S3StorageService } = await import('../../src/shared/storage/s3.js');
      env.S3_ENDPOINT = undefined;
      env.S3_ACCESS_KEY_ID = undefined;
      env.S3_SECRET_ACCESS_KEY = undefined;
      const unconfigured = new S3StorageService();
      expect(unconfigured.isConfigured()).toBe(false);
      await expect(unconfigured.createPresignedGetUrl('missing')).rejects.toThrow(/Object storage/);

      env.S3_ENDPOINT = 'http://localhost:9000';
      env.S3_ACCESS_KEY_ID = 'minioadmin';
      env.S3_SECRET_ACCESS_KEY = 'minioadmin';
      const configured = new S3StorageService();
      expect(configured.isConfigured()).toBe(true);

      s3SendMock.mockRejectedValueOnce(new Error('NoSuchBucket'));
      s3SendMock.mockResolvedValue({});
      expect(await configured.createPresignedPutUrl('uploads/a.png', 'image/png')).toBe(
        'https://minio.local/signed-url',
      );
      expect(await configured.createPresignedGetUrl('uploads/a.png')).toBe(
        'https://minio.local/signed-url',
      );
      expect(await configured.verifyObjectExists('uploads/a.png')).toBe(true);
      s3SendMock.mockRejectedValueOnce(new Error('NotFound'));
      expect(await configured.verifyObjectExists('uploads/missing.png')).toBe(false);
      await expect(configured.deleteObject('uploads/a.png')).resolves.toBeUndefined();
    } finally {
      env.S3_ENDPOINT = prevEndpoint;
      env.S3_ACCESS_KEY_ID = prevKey;
      env.S3_SECRET_ACCESS_KEY = prevSecret;
    }
  });
});
