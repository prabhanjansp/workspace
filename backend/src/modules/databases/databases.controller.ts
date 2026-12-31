import type { Request, Response } from 'express';
import { ForbiddenError } from '../../shared/errors/AppError.js';
import { asyncHandler, sendCreated, sendSuccess } from '../../shared/http/apiResponse.js';
import type {
  CreateDatabaseInput,
  CreateDatabasePropertyInput,
  CreateDatabaseRowInput,
  DatabaseDetailQuery,
  UpdateDatabaseInput,
  UpdateDatabasePropertyInput,
  UpdateDatabaseRowInput,
} from './databases.schema.js';
import type { DatabasesService } from './databases.service.js';

export class DatabasesController {
  constructor(private readonly databasesService: DatabasesService) {}

  listWorkspaceDatabases = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.workspaceId) throw new ForbiddenError();
    const databases = await this.databasesService.listWorkspaceDatabases(req.workspaceId);
    sendSuccess(res, req, { databases }, 'Workspace databases retrieved');
  });

  createDatabase = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.workspaceId) throw new ForbiddenError();
    const payload = await this.databasesService.createDatabase(
      req.workspaceId,
      req.user.id,
      req.body as CreateDatabaseInput,
    );
    sendCreated(res, req, payload, 'Database created successfully');
  });

  getDatabase = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.databaseId) throw new ForbiddenError();
    const payload = await this.databasesService.getDatabaseDetail(
      req.databaseId,
      req.query as unknown as DatabaseDetailQuery,
    );
    sendSuccess(res, req, payload, 'Database retrieved');
  });

  updateDatabase = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.databaseId || !req.workspaceId) throw new ForbiddenError();
    const database = await this.databasesService.updateDatabase(
      req.databaseId,
      req.workspaceId,
      req.user.id,
      req.body as UpdateDatabaseInput,
    );
    sendSuccess(res, req, { database }, 'Database updated successfully');
  });

  deleteDatabase = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.databaseId || !req.workspaceId) throw new ForbiddenError();
    await this.databasesService.deleteDatabase(req.databaseId, req.workspaceId, req.user.id);
    sendSuccess(res, req, { deletedDatabaseId: req.databaseId }, 'Database deleted permanently');
  });

  addProperty = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.databaseId || !req.workspaceId) throw new ForbiddenError();
    const property = await this.databasesService.addProperty(
      req.databaseId,
      req.workspaceId,
      req.user.id,
      req.body as CreateDatabasePropertyInput,
    );
    sendCreated(res, req, { property }, 'Database property created');
  });

  updateProperty = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.propertyId || !req.databaseId) throw new ForbiddenError();
    const property = await this.databasesService.updateProperty(
      req.propertyId,
      req.databaseId,
      req.user.id,
      req.body as UpdateDatabasePropertyInput,
    );
    sendSuccess(res, req, { property }, 'Database property updated');
  });

  deleteProperty = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.propertyId || !req.databaseId || !req.workspaceId) {
      throw new ForbiddenError();
    }
    await this.databasesService.deleteProperty(
      req.propertyId,
      req.databaseId,
      req.workspaceId,
      req.user.id,
    );
    sendSuccess(res, req, { deletedPropertyId: req.propertyId }, 'Database property deleted');
  });

  addRow = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.databaseId || !req.workspaceId) throw new ForbiddenError();
    const row = await this.databasesService.addRow(
      req.databaseId,
      req.workspaceId,
      req.user.id,
      req.body as CreateDatabaseRowInput,
    );
    sendCreated(res, req, { row }, 'Database row created');
  });

  updateRow = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.rowId || !req.databaseId || !req.workspaceId) {
      throw new ForbiddenError();
    }
    const row = await this.databasesService.updateRow(
      req.rowId,
      req.databaseId,
      req.workspaceId,
      req.body as UpdateDatabaseRowInput,
    );
    sendSuccess(res, req, { row }, 'Database row updated');
  });

  deleteRow = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.rowId || !req.databaseId || !req.workspaceId) {
      throw new ForbiddenError();
    }
    await this.databasesService.deleteRow(req.rowId, req.databaseId, req.workspaceId, req.user.id);
    sendSuccess(res, req, { deletedRowId: req.rowId }, 'Database row deleted');
  });
}
