import type { Request, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '../../shared/errors/AppError.js';
import { asyncHandler, sendCreated, sendSuccess } from '../../shared/http/apiResponse.js';
import type { CreatePageInput, UpdatePageInput } from './pages.schema.js';
import type { PagesService } from './pages.service.js';

export class PagesController {
  constructor(private readonly pagesService: PagesService) {}

  listWorkspacePages = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.workspaceId) throw new ForbiddenError();
    const showArchived = req.query.archived === 'true';

    if (showArchived) {
      const archived = await this.pagesService.listArchivedPages(req.workspaceId, req.user.id);
      sendSuccess(res, req, { archived }, 'Archived pages retrieved');
      return;
    }

    const payload = await this.pagesService.listWorkspacePages(req.workspaceId, req.user.id);
    sendSuccess(res, req, payload, 'Workspace pages retrieved');
  });

  createPage = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.workspaceId) throw new ForbiddenError();
    const page = await this.pagesService.createPage(
      req.workspaceId,
      req.user.id,
      req.body as CreatePageInput,
    );
    sendCreated(res, req, { page }, 'Page created successfully');
  });

  getPage = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.pageId) throw new UnauthorizedError();
    const page = await this.pagesService.getPageDetail(req.pageId, req.user.id);
    sendSuccess(res, req, { page }, 'Page retrieved');
  });

  updatePage = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.pageId || !req.workspaceId) throw new ForbiddenError();
    const page = await this.pagesService.updatePage(
      req.pageId,
      req.workspaceId,
      req.user.id,
      req.body as UpdatePageInput,
    );
    sendSuccess(res, req, { page }, 'Page updated successfully');
  });

  archivePage = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.pageId || !req.workspaceId) throw new ForbiddenError();
    const archivedCount = await this.pagesService.archivePage(
      req.pageId,
      req.workspaceId,
      req.user.id,
    );
    sendSuccess(res, req, { archivedPageId: req.pageId, archivedCount }, 'Page archived');
  });

  restorePage = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.pageId || !req.workspaceId) throw new ForbiddenError();
    const page = await this.pagesService.restorePage(req.pageId, req.workspaceId, req.user.id);
    sendSuccess(res, req, { page }, 'Page restored');
  });

  deletePage = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.pageId || !req.workspaceId) throw new ForbiddenError();
    await this.pagesService.deletePagePermanently(req.pageId, req.workspaceId, req.user.id);
    sendSuccess(res, req, { deletedPageId: req.pageId }, 'Page permanently deleted');
  });

  toggleFavorite = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.pageId) throw new UnauthorizedError();
    const result = await this.pagesService.toggleFavorite(req.pageId, req.user.id);
    sendSuccess(res, req, result, result.isFavorite ? 'Added to favorites' : 'Removed from favorites');
  });
}
