import type { Request, Response } from 'express';
import { ForbiddenError } from '../../shared/errors/AppError.js';
import { asyncHandler, sendCreated, sendSuccess } from '../../shared/http/apiResponse.js';
import type {
  RecordSearchHistoryInput,
  SearchQueryInput,
  SearchSuggestionsQueryInput,
} from './search.schema.js';
import type { SearchService } from './search.service.js';

export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  searchWorkspace = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.workspaceId) throw new ForbiddenError();
    const payload = await this.searchService.searchWorkspace(
      req.workspaceId,
      req.user.id,
      req.query as unknown as SearchQueryInput,
    );
    sendSuccess(res, req, payload, 'Search completed');
  });

  getSuggestions = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.workspaceId) throw new ForbiddenError();
    const payload = await this.searchService.getSuggestions(
      req.workspaceId,
      req.user.id,
      req.query as unknown as SearchSuggestionsQueryInput,
    );
    sendSuccess(res, req, payload, 'Search suggestions retrieved');
  });

  recordHistory = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.workspaceId) throw new ForbiddenError();
    const body = req.body as RecordSearchHistoryInput;
    const entry = await this.searchService.recordSearchHistory(
      req.workspaceId,
      req.user.id,
      body.query,
      body.type,
    );
    sendCreated(res, req, { entry }, 'Search recorded');
  });

  clearHistory = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.workspaceId) throw new ForbiddenError();
    const removedCount = await this.searchService.clearSearchHistory(req.workspaceId, req.user.id);
    sendSuccess(res, req, { removedCount }, 'Recent searches cleared');
  });
}
