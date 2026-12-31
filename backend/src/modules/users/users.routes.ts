import { Router, type RequestHandler } from 'express';
import { uploadRateLimiter } from '../../middleware/rateLimit.js';
import { validateRequest } from '../../middleware/validate.js';
import {
  confirmAvatarSchema,
  presignAvatarSchema,
  updateProfileSchema,
} from './users.schema.js';
import { UsersController } from './users.controller.js';
import type { UsersService } from './users.service.js';

export function createUsersRouter(usersService: UsersService, requireAuth: RequestHandler): Router {
  const router = Router();
  const controller = new UsersController(usersService);

  router.use(requireAuth);

  router.get('/me', controller.getMe);
  router.patch('/me', validateRequest({ body: updateProfileSchema }), controller.updateMe);
  router.post(
    '/me/avatar/presign',
    uploadRateLimiter,
    validateRequest({ body: presignAvatarSchema }),
    controller.presignAvatar,
  );
  router.post(
    '/me/avatar/confirm',
    validateRequest({ body: confirmAvatarSchema }),
    controller.confirmAvatar,
  );
  router.get('/me/avatar', controller.getAvatar);

  return router;
}
