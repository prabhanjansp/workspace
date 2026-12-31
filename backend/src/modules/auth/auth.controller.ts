import type { CookieOptions, Request, Response } from 'express';
import { env } from '../../config/env.js';
import { UnauthorizedError } from '../../shared/errors/AppError.js';
import { asyncHandler, sendCreated, sendSuccess } from '../../shared/http/apiResponse.js';
import type {
  LoginInput,
  PasswordResetConfirmInput,
  PasswordResetRequestInput,
  RegisterInput,
} from './auth.schema.js';
import type { AuthService } from './auth.service.js';

function getSessionCookieOptions(expiresAt?: Date): CookieOptions {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    ...(expiresAt ? { expires: expiresAt } : {}),
  };
}

function extractRequestMeta(req: Request) {
  const userAgent = req.header('user-agent') ?? null;
  const ipAddress = req.ip ?? req.socket.remoteAddress ?? null;
  return { userAgent, ipAddress };
}

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  register = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const result = await this.authService.register(
      req.body as RegisterInput,
      extractRequestMeta(req),
    );
    res.cookie(
      env.SESSION_COOKIE_NAME,
      result.rawSessionToken,
      getSessionCookieOptions(result.expiresAt),
    );
    sendCreated(res, req, { user: result.user }, 'Account registered successfully');
  });

  login = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const result = await this.authService.login(req.body as LoginInput, extractRequestMeta(req));
    res.cookie(
      env.SESSION_COOKIE_NAME,
      result.rawSessionToken,
      getSessionCookieOptions(result.expiresAt),
    );
    sendSuccess(res, req, { user: result.user }, 'Logged in successfully');
  });

  logout = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.sessionId) {
      throw new UnauthorizedError();
    }
    await this.authService.logout(req.sessionId);
    res.clearCookie(env.SESSION_COOKIE_NAME, getSessionCookieOptions());
    sendSuccess(res, req, { loggedOut: true }, 'Logged out successfully');
  });

  listSessions = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.sessionId) {
      throw new UnauthorizedError();
    }
    const sessions = await this.authService.listSessions(req.user.id, req.sessionId);
    sendSuccess(res, req, { sessions }, 'Active sessions retrieved');
  });

  revokeSession = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const sessionId = req.params.sessionId as string;
    await this.authService.revokeSession(req.user.id, sessionId);
    if (sessionId === req.sessionId) {
      res.clearCookie(env.SESSION_COOKIE_NAME, getSessionCookieOptions());
    }
    sendSuccess(res, req, { revokedSessionId: sessionId }, 'Session revoked');
  });

  revokeOtherSessions = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.sessionId) {
      throw new UnauthorizedError();
    }
    const revokedCount = await this.authService.revokeOtherSessions(req.user.id, req.sessionId);
    sendSuccess(res, req, { revokedCount }, 'Other sessions revoked');
  });

  requestPasswordReset = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const body = req.body as PasswordResetRequestInput;
    await this.authService.requestPasswordReset(body.email);
    sendSuccess(
      res,
      req,
      { accepted: true },
      'If an account exists for that email, a reset link has been sent.',
    );
  });

  confirmPasswordReset = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const body = req.body as PasswordResetConfirmInput;
    await this.authService.confirmPasswordReset(body.token, body.newPassword);
    res.clearCookie(env.SESSION_COOKIE_NAME, getSessionCookieOptions());
    sendSuccess(res, req, { reset: true }, 'Password has been reset successfully');
  });
}
