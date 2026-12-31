import type { UserDto } from '../users/users.types.js';

export interface AuthSessionResult {
  user: UserDto;
  rawSessionToken: string;
  expiresAt: Date;
}

export interface SessionMetadataInput {
  userAgent: string | null;
  ipAddress: string | null;
}

export interface SessionSummaryDto {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  isCurrent: boolean;
  lastActiveAt: string;
  expiresAt: string;
  createdAt: string;
}
