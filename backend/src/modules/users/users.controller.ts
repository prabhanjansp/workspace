import type { Request, Response } from 'express';
import { UnauthorizedError } from '../../shared/errors/AppError.js';
import { asyncHandler, sendCreated, sendSuccess } from '../../shared/http/apiResponse.js';
import type {
  ConfirmAvatarInput,
  PresignAvatarInput,
  UpdateProfileInput,
} from './users.schema.js';
import { UsersService } from './users.service.js';

export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  getMe = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const user = await this.usersService.getMe(req.user.id);
    sendSuccess(res, req, { user }, 'Current user profile retrieved');
  });

  updateMe = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const user = await this.usersService.updateMe(req.user.id, req.body as UpdateProfileInput);
    sendSuccess(res, req, { user }, 'Profile updated successfully');
  });

  presignAvatar = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const result = await this.usersService.presignAvatarUpload(
      req.user.id,
      req.body as PresignAvatarInput,
    );
    sendCreated(res, req, result, 'Presigned avatar upload URL generated');
  });

  confirmAvatar = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const user = await this.usersService.confirmAvatarUpload(
      req.user.id,
      req.body as ConfirmAvatarInput,
    );
    sendSuccess(res, req, { user }, 'Profile picture updated');
  });

  getAvatar = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const url = await this.usersService.getMyAvatarUrl(req.user.id);
    res.redirect(302, url);
  });
}
