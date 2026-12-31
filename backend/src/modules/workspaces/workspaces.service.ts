import crypto from 'node:crypto';
import { Prisma, type PrismaClient, type WorkspaceRole } from '@prisma/client';
import { env } from '../../config/env.js';
import {
  NOOP_CACHE_STORE,
  workspacePagesCachePrefix,
  type CacheStore,
} from '../../shared/cache/cache.service.js';
import type { Mailer } from '../../shared/email/mailer.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
  UnauthorizedError,
  ValidationError,
} from '../../shared/errors/AppError.js';
import { generateOpaqueToken, hashToken } from '../../shared/security/crypto.js';
import { canAssignRole, canRemoveMember } from '../../shared/security/permissions.js';
import type {
  CreateInvitationInput,
  CreateWorkspaceInput,
  UpdateWorkspaceInput,
} from './workspaces.schema.js';
import {
  slugifyWorkspaceName,
  type InvitationDto,
  type WorkspaceMemberDto,
  type WorkspaceSettingsDto,
  type WorkspaceSummaryDto,
} from './workspaces.types.js';

const INVITATION_TTL_DAYS = 7;

export class WorkspacesService {
  constructor(
    private readonly getPrisma: () => PrismaClient | null,
    private readonly mailer: Mailer,
    private readonly cache: CacheStore = NOOP_CACHE_STORE,
  ) {}

  private requireDb(): PrismaClient {
    const prisma = this.getPrisma();
    if (!prisma) {
      throw new ServiceUnavailableError('Database connection is required');
    }
    return prisma;
  }

  private toSettingsDto(raw: Prisma.JsonValue): WorkspaceSettingsDto {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      return {};
    }
    const obj = raw as Record<string, unknown>;
    return {
      ...(obj.defaultRole === 'EDITOR' || obj.defaultRole === 'VIEWER'
        ? { defaultRole: obj.defaultRole }
        : {}),
      ...(typeof obj.description === 'string' ? { description: obj.description } : {}),
    };
  }

  private toSummaryDto(
    workspace: {
      id: string;
      name: string;
      slug: string;
      icon: string | null;
      ownerId: string;
      settings: Prisma.JsonValue;
      createdAt: Date;
      updatedAt: Date;
      _count?: { members: number };
    },
    role: WorkspaceRole,
    memberCountOverride?: number,
  ): WorkspaceSummaryDto {
    return {
      id: workspace.id,
      name: workspace.name,
      slug: workspace.slug,
      icon: workspace.icon,
      ownerId: workspace.ownerId,
      settings: this.toSettingsDto(workspace.settings),
      role,
      memberCount: memberCountOverride ?? workspace._count?.members ?? 1,
      createdAt: workspace.createdAt.toISOString(),
      updatedAt: workspace.updatedAt.toISOString(),
    };
  }

  async listForUser(userId: string): Promise<WorkspaceSummaryDto[]> {
    const prisma = this.requireDb();
    const memberships = await prisma.workspaceMember.findMany({
      where: { userId },
      include: {
        workspace: {
          include: {
            _count: { select: { members: true } },
          },
        },
      },
      orderBy: { joinedAt: 'asc' },
    });

    return memberships.map((m) => this.toSummaryDto(m.workspace, m.role));
  }

  async createWorkspace(userId: string, input: CreateWorkspaceInput): Promise<WorkspaceSummaryDto> {
    const prisma = this.requireDb();
    let targetSlug = input.slug?.trim().toLowerCase() ?? slugifyWorkspaceName(input.name);

    const existingSlug = await prisma.workspace.findUnique({ where: { slug: targetSlug } });
    if (existingSlug) {
      if (input.slug) {
        throw new ConflictError('A workspace with this slug already exists');
      }
      targetSlug = `${targetSlug}-${crypto.randomBytes(2).toString('hex')}`;
    }

    const initialSettings: WorkspaceSettingsDto = {
      defaultRole: 'EDITOR',
      ...(input.description ? { description: input.description } : {}),
    };

    try {
      const workspace = await prisma.$transaction(async (tx) => {
        const created = await tx.workspace.create({
          data: {
            name: input.name.trim(),
            slug: targetSlug,
            icon: input.icon ?? 'compass',
            ownerId: userId,
            settings: initialSettings as Prisma.InputJsonValue,
          },
        });

        await tx.workspaceMember.create({
          data: {
            workspaceId: created.id,
            userId,
            role: 'OWNER',
          },
        });

        await tx.activityLog.create({
          data: {
            workspaceId: created.id,
            actorId: userId,
            action: 'WORKSPACE_CREATED',
            entityType: 'workspace',
            entityId: created.id,
            metadata: { name: created.name },
          },
        });

        return created;
      });

      return this.toSummaryDto(workspace, 'OWNER', 1);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictError('A workspace with this slug already exists');
      }
      throw error;
    }
  }

  async getById(workspaceId: string, callerRole: WorkspaceRole): Promise<WorkspaceSummaryDto> {
    const prisma = this.requireDb();
    const workspace = await prisma.workspace.findUnique({
      where: { id: workspaceId },
      include: {
        _count: { select: { members: true } },
      },
    });

    if (!workspace) {
      throw new NotFoundError('Workspace not found');
    }

    return this.toSummaryDto(workspace, callerRole);
  }

  async updateWorkspace(
    workspaceId: string,
    actorId: string,
    actorRole: WorkspaceRole,
    input: UpdateWorkspaceInput,
  ): Promise<WorkspaceSummaryDto> {
    const prisma = this.requireDb();

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.workspace.findUnique({ where: { id: workspaceId } });
      if (!existing) {
        throw new NotFoundError('Workspace not found');
      }

      const mergedSettings =
        input.settings !== undefined
          ? {
              ...this.toSettingsDto(existing.settings),
              ...input.settings,
            }
          : undefined;

      const workspace = await tx.workspace.update({
        where: { id: workspaceId },
        data: {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.icon !== undefined ? { icon: input.icon } : {}),
          ...(mergedSettings !== undefined
            ? { settings: mergedSettings as Prisma.InputJsonValue }
            : {}),
        },
        include: { _count: { select: { members: true } } },
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          actorId,
          action: 'WORKSPACE_UPDATED',
          entityType: 'workspace',
          entityId: workspaceId,
          metadata: {
            fields: Object.keys(input),
          },
        },
      });

      return workspace;
    });

    return this.toSummaryDto(updated, actorRole);
  }

  async deleteWorkspace(workspaceId: string): Promise<void> {
    const prisma = this.requireDb();
    const existing = await prisma.workspace.findUnique({ where: { id: workspaceId } });
    if (!existing) {
      throw new NotFoundError('Workspace not found');
    }
    await prisma.workspace.delete({ where: { id: workspaceId } });
  }

  async listMembers(workspaceId: string): Promise<WorkspaceMemberDto[]> {
    const prisma = this.requireDb();
    const members = await prisma.workspaceMember.findMany({
      where: { workspaceId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            displayName: true,
            avatarUrl: true,
            updatedAt: true,
          },
        },
      },
      orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
    });

    return members.map((m) => ({
      id: m.id,
      userId: m.user.id,
      email: m.user.email,
      displayName: m.user.displayName,
      avatarUrl: m.user.avatarUrl?.startsWith('s3://')
        ? `/api/v1/users/me/avatar?v=${m.user.updatedAt.getTime()}`
        : m.user.avatarUrl,
      role: m.role,
      joinedAt: m.joinedAt.toISOString(),
    }));
  }

  async updateMemberRole(
    workspaceId: string,
    actorId: string,
    actorRole: WorkspaceRole,
    memberId: string,
    nextRole: WorkspaceRole,
  ): Promise<WorkspaceMemberDto> {
    const prisma = this.requireDb();

    const updated = await prisma.$transaction(async (tx) => {
      const target = await tx.workspaceMember.findFirst({
        where: { id: memberId, workspaceId },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              displayName: true,
              avatarUrl: true,
              updatedAt: true,
            },
          },
        },
      });

      if (!target) {
        throw new NotFoundError('Workspace member not found');
      }

      if (!canAssignRole(actorRole, target.role, nextRole)) {
        throw new ForbiddenError('You do not have permission to assign this role');
      }

      if (target.role === 'OWNER' && nextRole !== 'OWNER') {
        const otherOwners = await tx.workspaceMember.findMany({
          where: {
            workspaceId,
            role: 'OWNER',
            id: { not: target.id },
          },
        });

        if (otherOwners.length === 0) {
          throw new ValidationError('Workspace must keep at least one OWNER');
        }

        const workspace = await tx.workspace.findUnique({ where: { id: workspaceId } });
        if (workspace && workspace.ownerId === target.userId && otherOwners[0]) {
          await tx.workspace.update({
            where: { id: workspaceId },
            data: { ownerId: otherOwners[0].userId },
          });
        }
      }

      const member = await tx.workspaceMember.update({
        where: { id: target.id },
        data: { role: nextRole },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              displayName: true,
              avatarUrl: true,
              updatedAt: true,
            },
          },
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          actorId,
          action: 'MEMBER_ROLE_UPDATED',
          entityType: 'workspace_member',
          entityId: member.id,
          metadata: { fromRole: target.role, toRole: nextRole, targetUserId: target.userId },
        },
      });

      if (target.userId !== actorId) {
        const ws = await tx.workspace.findUnique({
          where: { id: workspaceId },
          select: { name: true },
        });
        await tx.notification.create({
          data: {
            recipientId: target.userId,
            workspaceId,
            actorId,
            type: 'ROLE_CHANGE',
            title: `Role updated in "${ws?.name ?? 'Workspace'}"`,
            body: `Your role changed from ${target.role} to ${nextRole}.`,
            linkPath: `/workspace/${workspaceId}/settings`,
          },
        });
      }

      return member;
    });

    await this.cache.deleteByPrefix(workspacePagesCachePrefix(workspaceId));
    return {
      id: updated.id,
      userId: updated.user.id,
      email: updated.user.email,
      displayName: updated.user.displayName,
      avatarUrl: updated.user.avatarUrl,
      role: updated.role,
      joinedAt: updated.joinedAt.toISOString(),
    };
  }

  async removeMember(
    workspaceId: string,
    actorId: string,
    actorRole: WorkspaceRole,
    memberId: string,
  ): Promise<void> {
    const prisma = this.requireDb();

    await prisma.$transaction(async (tx) => {
      const target = await tx.workspaceMember.findFirst({
        where: { id: memberId, workspaceId },
      });

      if (!target) {
        throw new NotFoundError('Workspace member not found');
      }

      if (!canRemoveMember(actorRole, actorId, target.userId, target.role)) {
        throw new ForbiddenError('You do not have permission to remove this member');
      }

      if (target.role === 'OWNER') {
        const otherOwners = await tx.workspaceMember.findMany({
          where: {
            workspaceId,
            role: 'OWNER',
            id: { not: target.id },
          },
        });

        if (otherOwners.length === 0) {
          throw new ValidationError('Transfer workspace ownership before removing the sole OWNER');
        }

        const workspace = await tx.workspace.findUnique({ where: { id: workspaceId } });
        if (workspace && workspace.ownerId === target.userId && otherOwners[0]) {
          await tx.workspace.update({
            where: { id: workspaceId },
            data: { ownerId: otherOwners[0].userId },
          });
        }
      }

      await tx.workspaceMember.delete({ where: { id: target.id } });

      await tx.activityLog.create({
        data: {
          workspaceId,
          actorId,
          action: actorId === target.userId ? 'MEMBER_LEFT' : 'MEMBER_REMOVED',
          entityType: 'workspace_member',
          entityId: target.id,
          metadata: { removedUserId: target.userId },
        },
      });
    });

    await this.cache.deleteByPrefix(workspacePagesCachePrefix(workspaceId));
  }

  async listInvitations(workspaceId: string): Promise<InvitationDto[]> {
    const prisma = this.requireDb();
    const now = new Date();
    const invitations = await prisma.invitation.findMany({
      where: {
        workspaceId,
        status: 'PENDING',
        expiresAt: { gt: now },
      },
      include: {
        inviter: {
          select: { id: true, displayName: true, email: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return invitations.map((inv) => ({
      id: inv.id,
      workspaceId: inv.workspaceId,
      email: inv.email,
      role: inv.role,
      status: inv.status,
      expiresAt: inv.expiresAt.toISOString(),
      createdAt: inv.createdAt.toISOString(),
      inviter: inv.inviter,
    }));
  }

  async createInvitation(
    workspaceId: string,
    actorId: string,
    actorName: string,
    input: CreateInvitationInput,
  ): Promise<InvitationDto> {
    const prisma = this.requireDb();
    const email = input.email.trim().toLowerCase();
    const now = new Date();

    const workspace = await prisma.workspace.findUnique({ where: { id: workspaceId } });
    if (!workspace) {
      throw new NotFoundError('Workspace not found');
    }

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      const existingMember = await prisma.workspaceMember.findUnique({
        where: {
          workspaceId_userId: { workspaceId, userId: existingUser.id },
        },
      });
      if (existingMember) {
        throw new ConflictError('User is already a member of this workspace');
      }
    }

    const existingPending = await prisma.invitation.findFirst({
      where: {
        workspaceId,
        email,
        status: 'PENDING',
        expiresAt: { gt: now },
      },
    });
    if (existingPending) {
      throw new ConflictError('A pending invitation already exists for this email');
    }

    const rawToken = generateOpaqueToken();
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(now.getTime() + INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000);

    const created = await prisma.$transaction(async (tx) => {
      const invitation = await tx.invitation.create({
        data: {
          workspaceId,
          inviterId: actorId,
          email,
          role: input.role,
          tokenHash,
          expiresAt,
        },
        include: {
          inviter: { select: { id: true, displayName: true, email: true } },
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          actorId,
          action: 'INVITATION_CREATED',
          entityType: 'invitation',
          entityId: invitation.id,
          metadata: { email, role: input.role },
        },
      });

      return invitation;
    });

    const inviteUrl = `${env.APP_BASE_URL}/invite/${encodeURIComponent(rawToken)}`;
    await this.mailer.sendWorkspaceInvitationEmail({
      to: email,
      inviterName: actorName,
      workspaceName: workspace.name,
      role: input.role,
      inviteUrl,
      expiresDays: INVITATION_TTL_DAYS,
    });

    return {
      id: created.id,
      workspaceId: created.workspaceId,
      email: created.email,
      role: created.role,
      status: created.status,
      expiresAt: created.expiresAt.toISOString(),
      createdAt: created.createdAt.toISOString(),
      inviter: created.inviter,
    };
  }

  async revokeInvitation(
    workspaceId: string,
    actorId: string,
    invitationId: string,
  ): Promise<void> {
    const prisma = this.requireDb();
    const invitation = await prisma.invitation.findFirst({
      where: { id: invitationId, workspaceId, status: 'PENDING' },
    });

    if (!invitation) {
      throw new NotFoundError('Pending invitation not found');
    }

    await prisma.$transaction(async (tx) => {
      await tx.invitation.update({
        where: { id: invitation.id },
        data: { status: 'REVOKED' },
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          actorId,
          action: 'INVITATION_REVOKED',
          entityType: 'invitation',
          entityId: invitation.id,
          metadata: { email: invitation.email },
        },
      });
    });
  }

  async acceptInvitation(
    rawToken: string,
    userId: string,
    userEmail: string,
  ): Promise<WorkspaceSummaryDto> {
    const prisma = this.requireDb();
    const tokenHash = hashToken(rawToken.trim());
    const now = new Date();

    const invitation = await prisma.invitation.findUnique({
      where: { tokenHash },
      include: { workspace: true },
    });

    if (!invitation || invitation.status !== 'PENDING' || invitation.expiresAt <= now) {
      throw new UnauthorizedError('Invitation link is invalid or has expired');
    }

    if (invitation.email.toLowerCase() !== userEmail.toLowerCase()) {
      throw new ForbiddenError('This invitation was issued for a different email address');
    }

    const existingMember = await prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: { workspaceId: invitation.workspaceId, userId },
      },
    });
    if (existingMember) {
      throw new ConflictError('You are already a member of this workspace');
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.invitation.update({
        where: { id: invitation.id },
        data: { status: 'ACCEPTED' },
      });

      await tx.workspaceMember.create({
        data: {
          workspaceId: invitation.workspaceId,
          userId,
          role: invitation.role,
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId: invitation.workspaceId,
          actorId: userId,
          action: 'MEMBER_JOINED',
          entityType: 'workspace_member',
          entityId: userId,
          metadata: { role: invitation.role },
        },
      });

      return tx.workspace.findUniqueOrThrow({
        where: { id: invitation.workspaceId },
        include: { _count: { select: { members: true } } },
      });
    });

    await this.cache.deleteByPrefix(workspacePagesCachePrefix(invitation.workspaceId));
    return this.toSummaryDto(result, invitation.role);
  }
}
