import crypto from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import {
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
  ValidationError,
} from '../../shared/errors/AppError.js';
import type { StorageService } from '../../shared/storage/s3.js';
import type {
  ConfirmAvatarInput,
  PresignAvatarInput,
  UpdateProfileInput,
} from './users.schema.js';
import { toUserDto, type UserDto } from './users.types.js';

const MIME_TO_EXT: Record<PresignAvatarInput['mimeType'], string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

export class UsersService {
  constructor(
    private readonly getPrisma: () => PrismaClient | null,
    private readonly storage: StorageService,
  ) {}

  private requireDb(): PrismaClient {
    const prisma = this.getPrisma();
    if (!prisma) {
      throw new ServiceUnavailableError('Database connection is required for user profile operations');
    }
    return prisma;
  }

  async getMe(userId: string): Promise<UserDto> {
    const prisma = this.requireDb();
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundError('User account not found');
    }
    return toUserDto(user);
  }

  async updateMe(userId: string, input: UpdateProfileInput): Promise<UserDto> {
    const prisma = this.requireDb();
    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
        ...(input.themePreference !== undefined ? { themePreference: input.themePreference } : {}),
        ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
      },
    });
    return toUserDto(updated);
  }

  async presignAvatarUpload(
    userId: string,
    input: PresignAvatarInput,
  ): Promise<{ uploadUrl: string; objectKey: string; expiresInSeconds: number }> {
    const ext = MIME_TO_EXT[input.mimeType];
    const objectKey = `avatars/${userId}/${crypto.randomUUID()}.${ext}`;
    const uploadUrl = await this.storage.createPresignedPutUrl(objectKey, input.mimeType);

    return {
      uploadUrl,
      objectKey,
      expiresInSeconds: 300,
    };
  }

  async confirmAvatarUpload(userId: string, input: ConfirmAvatarInput): Promise<UserDto> {
    const expectedPrefix = `avatars/${userId}/`;
    if (!input.objectKey.startsWith(expectedPrefix) || input.objectKey.includes('..')) {
      throw new ForbiddenError('Avatar object key does not belong to the authenticated user');
    }

    const exists = await this.storage.verifyObjectExists(input.objectKey);
    if (!exists) {
      throw new ValidationError('Uploaded avatar object was not found in storage');
    }

    const prisma = this.requireDb();
    const updated = await prisma.user.update({
      where: { id: userId },
      data: { avatarUrl: `s3://${input.objectKey}` },
    });
    return toUserDto(updated);
  }

  async getMyAvatarUrl(userId: string): Promise<string> {
    const prisma = this.requireDb();
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.avatarUrl) {
      throw new NotFoundError('No avatar configured for this user');
    }

    if (user.avatarUrl.startsWith('s3://')) {
      const objectKey = user.avatarUrl.slice('s3://'.length);
      return this.storage.createPresignedGetUrl(objectKey);
    }

    return user.avatarUrl;
  }
}
