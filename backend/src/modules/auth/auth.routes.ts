import { Router, type RequestHandler } from 'express';
import { authRateLimiter } from '../../middleware/rateLimit.js';
import { validateRequest } from '../../middleware/validate.js';
import {
  loginSchema,
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  registerSchema,
  revokeSessionParamsSchema,
} from './auth.schema.js';
import { AuthController } from './auth.controller.js';
import type { AuthService } from './auth.service.js';

export function createAuthRouter(authService: AuthService, requireAuth: RequestHandler): Router {
  const router = Router();
  const controller = new AuthController(authService);

  router.post(
    '/register',
    authRateLimiter,
    validateRequest({ body: registerSchema }),
    controller.register,
  );
  router.post('/login', authRateLimiter, validateRequest({ body: loginSchema }), controller.login);
  router.post(
    '/password-reset/request',
    authRateLimiter,
    validateRequest({ body: passwordResetRequestSchema }),
    controller.requestPasswordReset,
  );
  router.post(
    '/password-reset/confirm',
    authRateLimiter,
    validateRequest({ body: passwordResetConfirmSchema }),
    controller.confirmPasswordReset,
  );

  router.post('/logout', requireAuth, controller.logout);
  router.get('/sessions', requireAuth, controller.listSessions);
  router.delete('/sessions', requireAuth, controller.revokeOtherSessions);
  router.delete(
    '/sessions/:sessionId',
    requireAuth,
    validateRequest({ params: revokeSessionParamsSchema }),
    controller.revokeSession,
  );

  return router;
}
