import type { Request, Response } from 'express';
import { ForbiddenError } from '../../shared/errors/AppError.js';
import { asyncHandler, sendSuccess } from '../../shared/http/apiResponse.js';
import type {
  ExtractTasksInput,
  OrganizeInput,
  RagAskInput,
  SummarizeInput,
  WriteAssistInput,
} from './ai.schema.js';
import type { AiService } from './ai.service.js';

export class AiController {
  constructor(private readonly aiService: AiService) {}

  askWorkspace = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.workspaceId) throw new ForbiddenError();
    const result = await this.aiService.askWorkspace(
      req.workspaceId,
      req.user.id,
      req.body as RagAskInput,
    );
    sendSuccess(res, req, result, 'AI knowledge search completed');
  });

  getUsage = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.workspaceId) throw new ForbiddenError();
    const result = await this.aiService.getWorkspaceUsage(req.workspaceId);
    sendSuccess(res, req, result, 'AI usage metrics fetched');
  });

  reindexWorkspace = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.workspaceId) throw new ForbiddenError();
    const result = await this.aiService.reindexWorkspace(req.workspaceId, req.user.id);
    sendSuccess(res, req, result, 'Workspace pages indexed for vector search');
  });

  indexPage = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new ForbiddenError();
    const pageId = String(req.params.pageId);
    const result = await this.aiService.indexPage(pageId, req.user.id);
    sendSuccess(res, req, result, 'Page vector chunks synchronized');
  });

  summarizePage = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new ForbiddenError();
    const pageId = String(req.params.pageId);
    const result = await this.aiService.summarizePage(
      pageId,
      req.user.id,
      req.body as SummarizeInput,
    );
    sendSuccess(res, req, result, 'Page summarized successfully');
  });

  extractTasks = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new ForbiddenError();
    const pageId = String(req.params.pageId);
    const result = await this.aiService.extractTasks(
      pageId,
      req.user.id,
      req.body as ExtractTasksInput,
    );
    sendSuccess(res, req, result, 'Action tasks extracted successfully');
  });

  writeAssist = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new ForbiddenError();
    const pageId = String(req.params.pageId);
    const result = await this.aiService.writeAssist(
      pageId,
      req.user.id,
      req.body as WriteAssistInput,
    );
    sendSuccess(res, req, result, 'Writing suggestion generated');
  });

  suggestOrganization = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new ForbiddenError();
    const pageId = String(req.params.pageId);
    const result = await this.aiService.suggestOrganization(
      pageId,
      req.user.id,
      req.body as OrganizeInput,
    );
    sendSuccess(res, req, result, 'Organization suggestions generated');
  });
}
