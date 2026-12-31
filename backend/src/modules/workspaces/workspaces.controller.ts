import type { Request, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '../../shared/errors/AppError.js';
import { asyncHandler, sendCreated, sendSuccess } from '../../shared/http/apiResponse.js';
import type {
  CreateInvitationInput,
  CreateWorkspaceInput,
  UpdateMemberRoleInput,
  UpdateWorkspaceInput,
} from './workspaces.schema.js';
import type { WorkspacesService } from './workspaces.service.js';

export class WorkspacesController {
  constructor(private readonly workspacesService: WorkspacesService) {}

  listMine = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    const workspaces = await this.workspacesService.listForUser(req.user.id);
    sendSuccess(res, req, { workspaces }, 'Workspaces retrieved');
  });

  create = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    const workspace = await this.workspacesService.createWorkspace(
      req.user.id,
      req.body as CreateWorkspaceInput,
    );
    sendCreated(res, req, { workspace }, 'Workspace created successfully');
  });

  getOne = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.workspaceId || !req.workspaceRole) throw new ForbiddenError();
    const workspace = await this.workspacesService.getById(req.workspaceId, req.workspaceRole);
    sendSuccess(res, req, { workspace }, 'Workspace retrieved');
  });

  update = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.workspaceId || !req.workspaceRole) throw new ForbiddenError();
    const workspace = await this.workspacesService.updateWorkspace(
      req.workspaceId,
      req.user.id,
      req.workspaceRole,
      req.body as UpdateWorkspaceInput,
    );
    sendSuccess(res, req, { workspace }, 'Workspace updated successfully');
  });

  remove = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.workspaceId || req.workspaceRole !== 'OWNER') {
      throw new ForbiddenError('Only workspace owners can delete a workspace');
    }
    await this.workspacesService.deleteWorkspace(req.workspaceId);
    sendSuccess(res, req, { deletedWorkspaceId: req.workspaceId }, 'Workspace deleted');
  });

  listMembers = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.workspaceId) throw new ForbiddenError();
    const members = await this.workspacesService.listMembers(req.workspaceId);
    sendSuccess(res, req, { members }, 'Workspace members retrieved');
  });

  updateMemberRole = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.workspaceId || !req.workspaceRole) throw new ForbiddenError();
    const body = req.body as UpdateMemberRoleInput;
    const member = await this.workspacesService.updateMemberRole(
      req.workspaceId,
      req.user.id,
      req.workspaceRole,
      req.params.memberId as string,
      body.role,
    );
    sendSuccess(res, req, { member }, 'Member role updated');
  });

  removeMember = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.workspaceId || !req.workspaceRole) throw new ForbiddenError();
    const memberId = req.params.memberId as string;
    await this.workspacesService.removeMember(
      req.workspaceId,
      req.user.id,
      req.workspaceRole,
      memberId,
    );
    sendSuccess(res, req, { removedMemberId: memberId }, 'Member removed from workspace');
  });

  listInvitations = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.workspaceId) throw new ForbiddenError();
    const invitations = await this.workspacesService.listInvitations(req.workspaceId);
    sendSuccess(res, req, { invitations }, 'Pending invitations retrieved');
  });

  createInvitation = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.workspaceId) throw new ForbiddenError();
    const invitation = await this.workspacesService.createInvitation(
      req.workspaceId,
      req.user.id,
      req.user.displayName,
      req.body as CreateInvitationInput,
    );
    sendCreated(res, req, { invitation }, 'Invitation sent successfully');
  });

  revokeInvitation = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.workspaceId) throw new ForbiddenError();
    const invitationId = req.params.invitationId as string;
    await this.workspacesService.revokeInvitation(req.workspaceId, req.user.id, invitationId);
    sendSuccess(res, req, { revokedInvitationId: invitationId }, 'Invitation revoked');
  });

  acceptInvitation = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    const workspace = await this.workspacesService.acceptInvitation(
      req.params.token as string,
      req.user.id,
      req.user.email,
    );
    sendSuccess(res, req, { workspace }, 'Joined workspace successfully');
  });
}
