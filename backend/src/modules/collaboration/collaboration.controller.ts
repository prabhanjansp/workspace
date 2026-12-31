import type { Request, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '../../shared/errors/AppError.js';
import { asyncHandler, sendCreated, sendSuccess } from '../../shared/http/apiResponse.js';
import type {
  ActivityQueryInput,
  CreateCommentInput,
  NotificationsQueryInput,
  UpdateCommentInput,
  UpdatePageShareInput,
  UpsertPageShareMemberInput,
} from './collaboration.schema.js';
import type { CollaborationService } from './collaboration.service.js';

export class CollaborationController {
  constructor(private readonly collaborationService: CollaborationService) {}

  getPageShareState = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.pageId) throw new ForbiddenError();
    const share = await this.collaborationService.getPageShareState(req.pageId);
    sendSuccess(res, req, { share }, 'Page sharing settings retrieved');
  });

  updatePageVisibility = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.pageId || !req.workspaceId) throw new ForbiddenError();
    const share = await this.collaborationService.updatePageVisibility(
      req.pageId,
      req.workspaceId,
      req.user.id,
      req.body as UpdatePageShareInput,
    );
    sendSuccess(res, req, { share }, 'Page visibility updated');
  });

  upsertShareMember = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.pageId || !req.workspaceId) throw new ForbiddenError();
    const share = await this.collaborationService.upsertPagePermission(
      req.pageId,
      req.workspaceId,
      req.user.id,
      req.body as UpsertPageShareMemberInput,
    );
    sendSuccess(res, req, { share }, 'Page collaborator updated');
  });

  removeShareMember = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.pageId || !req.workspaceId) throw new ForbiddenError();
    const share = await this.collaborationService.removePagePermission(
      req.pageId,
      req.workspaceId,
      req.user.id,
      String(req.params.userId),
    );
    sendSuccess(res, req, { share }, 'Page collaborator removed');
  });

  getPublicPage = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const page = await this.collaborationService.getPublicPage(String(req.params.pageId));
    sendSuccess(res, req, { page }, 'Public page retrieved');
  });

  listComments = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.pageId) throw new ForbiddenError();
    const comments = await this.collaborationService.listPageComments(req.pageId);
    sendSuccess(res, req, { comments }, 'Comments retrieved');
  });

  createComment = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.pageId || !req.workspaceId) throw new ForbiddenError();
    const comment = await this.collaborationService.createComment(
      req.pageId,
      req.workspaceId,
      req.user.id,
      req.body as CreateCommentInput,
    );
    sendCreated(res, req, { comment }, 'Comment added');
  });

  updateComment = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.commentId || !req.workspaceId || !req.workspaceRole) {
      throw new ForbiddenError();
    }
    const comment = await this.collaborationService.updateComment(
      req.commentId,
      req.workspaceId,
      req.user.id,
      req.workspaceRole,
      req.body as UpdateCommentInput,
    );
    sendSuccess(res, req, { comment }, 'Comment updated');
  });

  deleteComment = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.commentId || !req.workspaceId || !req.workspaceRole) {
      throw new ForbiddenError();
    }
    await this.collaborationService.deleteComment(
      req.commentId,
      req.workspaceId,
      req.user.id,
      req.workspaceRole,
    );
    sendSuccess(res, req, { deletedCommentId: req.commentId }, 'Comment deleted');
  });

  listVersions = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.pageId) throw new ForbiddenError();
    const versions = await this.collaborationService.listPageVersions(req.pageId);
    sendSuccess(res, req, { versions }, 'Version history retrieved');
  });

  saveVersion = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.pageId || !req.workspaceId) throw new ForbiddenError();
    const version = await this.collaborationService.savePageSnapshot(
      req.pageId,
      req.workspaceId,
      req.user.id,
    );
    sendCreated(res, req, { version }, 'Version snapshot saved');
  });

  getVersionDetail = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.pageId) throw new ForbiddenError();
    const version = await this.collaborationService.getPageVersionDetail(
      req.pageId,
      String(req.params.versionId),
    );
    sendSuccess(res, req, { version }, 'Version snapshot retrieved');
  });

  restoreVersion = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.pageId || !req.workspaceId) throw new ForbiddenError();
    const restored = await this.collaborationService.restorePageVersion(
      req.pageId,
      req.workspaceId,
      req.user.id,
      String(req.params.versionId),
    );
    sendSuccess(res, req, restored, 'Version restored cleanly');
  });

  listNotifications = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    const payload = await this.collaborationService.listUserNotifications(
      req.user.id,
      req.query as unknown as NotificationsQueryInput,
    );
    sendSuccess(res, req, payload, 'Notifications retrieved');
  });

  markNotificationRead = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    await this.collaborationService.markNotificationRead(
      String(req.params.notificationId),
      req.user.id,
    );
    sendSuccess(res, req, { readNotificationId: req.params.notificationId }, 'Notification marked read');
  });

  markAllNotificationsRead = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    const updatedCount = await this.collaborationService.markAllNotificationsRead(req.user.id);
    sendSuccess(res, req, { updatedCount }, 'All notifications marked read');
  });

  listWorkspaceActivity = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.workspaceId || !req.workspaceRole) throw new ForbiddenError();
    const activity = await this.collaborationService.listWorkspaceActivity(
      req.workspaceId,
      req.user.id,
      req.workspaceRole,
      req.query as unknown as ActivityQueryInput,
    );
    sendSuccess(res, req, { activity }, 'Workspace activity retrieved');
  });
}
