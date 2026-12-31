import type { Request, Response } from 'express';
import { ForbiddenError } from '../../shared/errors/AppError.js';
import { asyncHandler, sendCreated, sendSuccess } from '../../shared/http/apiResponse.js';
import type {
  CreateBlockInput,
  SyncPageContentInput,
  UpdateBlockInput,
} from './blocks.schema.js';
import type { BlocksService } from './blocks.service.js';

export class BlocksController {
  constructor(private readonly blocksService: BlocksService) {}

  getPageBlocks = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.pageId) throw new ForbiddenError();
    const payload = await this.blocksService.getPageBlocks(req.pageId);
    sendSuccess(res, req, payload, 'Page blocks retrieved');
  });

  syncPageContent = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.pageId || !req.workspaceId) throw new ForbiddenError();
    const payload = await this.blocksService.syncPageContent(
      req.pageId,
      req.workspaceId,
      req.user.id,
      req.body as SyncPageContentInput,
    );
    sendSuccess(res, req, payload, 'Document saved successfully');
  });

  createBlock = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.pageId || !req.workspaceId) throw new ForbiddenError();
    const result = await this.blocksService.createBlock(
      req.pageId,
      req.workspaceId,
      req.user.id,
      req.body as CreateBlockInput,
    );
    sendCreated(res, req, result, 'Block created successfully');
  });

  updateBlock = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.blockId || !req.pageId || !req.workspaceId) {
      throw new ForbiddenError();
    }
    const result = await this.blocksService.updateBlock(
      req.blockId,
      req.pageId,
      req.workspaceId,
      req.user.id,
      req.body as UpdateBlockInput,
    );
    sendSuccess(res, req, result, 'Block updated successfully');
  });

  deleteBlock = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.blockId || !req.pageId || !req.workspaceId) {
      throw new ForbiddenError();
    }
    const result = await this.blocksService.deleteBlock(
      req.blockId,
      req.pageId,
      req.workspaceId,
      req.user.id,
    );
    sendSuccess(res, req, result, 'Block deleted successfully');
  });
}
