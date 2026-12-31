import type { WorkspaceRole } from '@prisma/client';

export interface AuthenticatedUser {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  themePreference: string;
  createdAt: Date;
  updatedAt: Date;
}

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      user?: AuthenticatedUser;
      sessionId?: string;
      workspaceId?: string;
      workspaceRole?: WorkspaceRole;
      pageId?: string;
      blockId?: string;
      attachmentId?: string;
      databaseId?: string;
      propertyId?: string;
      rowId?: string;
      commentId?: string;
    }
  }
}
