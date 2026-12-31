import crypto from 'node:crypto';
import { NotificationType, type Prisma, type PrismaClient, type WorkspaceRole } from '@prisma/client';
import {
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
  ValidationError,
} from '../../shared/errors/AppError.js';
import { hasMinimumRole } from '../../shared/security/permissions.js';
import { canUserAccessPage } from '../../middleware/rbac.js';
import {
  extractPlainTextFromNodes,
  prepareIncomingBlock,
  reconstructTiptapDocument,
} from '../blocks/blocks.mapper.js';
import {
  NOOP_CACHE_STORE,
  workspacePagesCachePrefix,
  type CacheStore,
} from '../../shared/cache/cache.service.js';
import { NOOP_REALTIME_EMITTER, type RealtimeEmitter } from '../realtime/realtime.types.js';
import type { TiptapDocumentJson, TiptapNodeJson } from '../blocks/blocks.types.js';
import type {
  ActivityQueryInput,
  CreateCommentInput,
  NotificationsQueryInput,
  UpdateCommentInput,
  UpdatePageShareInput,
  UpsertPageShareMemberInput,
} from './collaboration.schema.js';
import type {
  ActivityLogDto,
  CommentDto,
  NotificationsResponseDto,
  PageShareStateDto,
  PageVersionDetailDto,
  PageVersionSummaryDto,
  PublicPageDto,
} from './collaboration.types.js';
import { computeLineDiff, extractSnapshotLines } from './versions.diff.js';

interface StoredSnapshotPayload {
  title?: string;
  blocks?: TiptapNodeJson[];
  plainText?: string;
}

function parseSnapshot(raw: Prisma.JsonValue, fallbackTitle: string): {
  title: string;
  blocks: TiptapNodeJson[];
  plainText: string;
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { title: fallbackTitle, blocks: [], plainText: '' };
  }
  const obj = raw as StoredSnapshotPayload;
  const title = typeof obj.title === 'string' ? obj.title : fallbackTitle;
  const blocks = Array.isArray(obj.blocks) ? obj.blocks : [];
  const plainText =
    typeof obj.plainText === 'string' ? obj.plainText : extractPlainTextFromNodes(blocks);
  return { title, blocks, plainText };
}

export class CollaborationService {
  constructor(
    private readonly getPrisma: () => PrismaClient | null,
    private readonly realtime: RealtimeEmitter = NOOP_REALTIME_EMITTER,
    private readonly cache: CacheStore = NOOP_CACHE_STORE,
  ) {}

  private requireDb(): PrismaClient {
    const prisma = this.getPrisma();
    if (!prisma) {
      throw new ServiceUnavailableError('Database connection is required');
    }
    return prisma;
  }

  // ==================== Sharing & Public Read ====================

  async getPageShareState(pageId: string): Promise<PageShareStateDto> {
    const prisma = this.requireDb();
    const page = await prisma.page.findUnique({
      where: { id: pageId },
      select: {
        id: true,
        workspaceId: true,
        visibility: true,
        permissions: {
          include: {
            user: {
              select: { id: true, email: true, displayName: true, avatarUrl: true },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!page) {
      throw new NotFoundError('Page not found');
    }

    return {
      pageId: page.id,
      workspaceId: page.workspaceId,
      visibility: page.visibility,
      publicPath: `/public/pages/${page.id}`,
      permissions: page.permissions.map((perm) => ({
        id: perm.id,
        pageId: perm.pageId,
        userId: perm.userId,
        email: perm.user.email,
        displayName: perm.user.displayName,
        avatarUrl: perm.user.avatarUrl,
        role: perm.role,
        createdAt: perm.createdAt.toISOString(),
      })),
    };
  }

  async updatePageVisibility(
    pageId: string,
    workspaceId: string,
    actorId: string,
    input: UpdatePageShareInput,
  ): Promise<PageShareStateDto> {
    const prisma = this.requireDb();
    await prisma.$transaction(async (tx) => {
      const page = await tx.page.findFirst({
        where: { id: pageId, workspaceId },
        select: { id: true, isArchived: true, title: true },
      });
      if (!page) {
        throw new NotFoundError('Page not found');
      }
      if (page.isArchived) {
        throw new ValidationError('Restore archived page before changing sharing settings');
      }

      await tx.page.update({
        where: { id: pageId },
        data: { visibility: input.visibility },
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          actorId,
          pageId,
          action: 'PAGE_VISIBILITY_CHANGED',
          entityType: 'page',
          entityId: pageId,
          metadata: { visibility: input.visibility, title: page.title },
        },
      });
    });

    const share = await this.getPageShareState(pageId);
    await this.cache.deleteByPrefix(workspacePagesCachePrefix(workspaceId));
    this.realtime.emitShareUpdated(pageId, {
      pageId,
      visibility: share.visibility,
    });
    this.realtime.revalidatePageRoom(pageId);
    return share;
  }

  async upsertPagePermission(
    pageId: string,
    workspaceId: string,
    actorId: string,
    input: UpsertPageShareMemberInput,
  ): Promise<PageShareStateDto> {
    const prisma = this.requireDb();

    await prisma.$transaction(async (tx) => {
      const [page, membership] = await Promise.all([
        tx.page.findFirst({
          where: { id: pageId, workspaceId, isArchived: false },
          select: { id: true, title: true },
        }),
        tx.workspaceMember.findUnique({
          where: {
            workspaceId_userId: { workspaceId, userId: input.userId },
          },
          select: { userId: true },
        }),
      ]);

      if (!page) {
        throw new NotFoundError('Page not found');
      }
      if (!membership) {
        throw new ValidationError('User must be a member of this workspace before page sharing');
      }

      await tx.pagePermission.upsert({
        where: {
          pageId_userId: { pageId, userId: input.userId },
        },
        create: {
          pageId,
          userId: input.userId,
          grantedById: actorId,
          role: input.role,
        },
        update: {
          role: input.role,
          grantedById: actorId,
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          actorId,
          pageId,
          action: 'PAGE_SHARED',
          entityType: 'page',
          entityId: pageId,
          metadata: { targetUserId: input.userId, role: input.role },
        },
      });

      if (input.userId !== actorId) {
        await tx.notification.create({
          data: {
            recipientId: input.userId,
            workspaceId,
            actorId,
            type: NotificationType.PAGE_SHARED,
            title: `Shared "${page.title}" with you`,
            body: `You were granted ${input.role} access.`,
            linkPath: `/workspace/${workspaceId}/pages/${pageId}`,
          },
        });
      }
    });

    const share = await this.getPageShareState(pageId);
    await this.cache.deleteByPrefix(workspacePagesCachePrefix(workspaceId));
    this.realtime.emitShareUpdated(pageId, {
      pageId,
      visibility: share.visibility,
    });
    this.realtime.revalidatePageRoom(pageId);
    if (input.userId !== actorId) {
      this.realtime.emitNotificationNew(input.userId, { notificationCountDelta: 1 });
    }
    return share;
  }

  async removePagePermission(
    pageId: string,
    workspaceId: string,
    actorId: string,
    targetUserId: string,
  ): Promise<PageShareStateDto> {
    const prisma = this.requireDb();

    await prisma.$transaction(async (tx) => {
      const existing = await tx.pagePermission.findUnique({
        where: {
          pageId_userId: { pageId, userId: targetUserId },
        },
      });
      if (!existing) {
        throw new NotFoundError('Page permission entry not found');
      }

      await tx.pagePermission.delete({
        where: { id: existing.id },
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          actorId,
          pageId,
          action: 'PAGE_SHARE_REMOVED',
          entityType: 'page',
          entityId: pageId,
          metadata: { targetUserId },
        },
      });
    });

    const share = await this.getPageShareState(pageId);
    await this.cache.deleteByPrefix(workspacePagesCachePrefix(workspaceId));
    this.realtime.emitShareUpdated(pageId, {
      pageId,
      visibility: share.visibility,
    });
    this.realtime.revalidatePageRoom(pageId);
    return share;
  }

  async getPublicPage(pageId: string): Promise<PublicPageDto> {
    const prisma = this.requireDb();
    const page = await prisma.page.findFirst({
      where: {
        id: pageId,
        visibility: 'PUBLIC_READ',
        isArchived: false,
      },
      include: {
        blocks: {
          where: { parentBlockId: null },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        },
      },
    });

    if (!page) {
      throw new NotFoundError('Public page not found or public access is disabled');
    }

    return {
      id: page.id,
      title: page.title,
      icon: page.icon,
      coverUrl: page.coverUrl,
      updatedAt: page.updatedAt.toISOString(),
      document: reconstructTiptapDocument(page.blocks),
    };
  }

  // ==================== Threaded Comments ====================

  async listPageComments(pageId: string): Promise<CommentDto[]> {
    const prisma = this.requireDb();
    const rows = await prisma.comment.findMany({
      where: { pageId },
      include: {
        author: {
          select: { id: true, displayName: true, avatarUrl: true },
        },
      },
      orderBy: [{ createdAt: 'asc' }],
    });

    const map = new Map<string, CommentDto>();
    const roots: CommentDto[] = [];

    for (const row of rows) {
      map.set(row.id, {
        id: row.id,
        pageId: row.pageId,
        blockId: row.blockId,
        parentCommentId: row.parentCommentId,
        body: row.body,
        isResolved: row.isResolved,
        author: row.author,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        replies: [],
      });
    }

    for (const dto of map.values()) {
      if (dto.parentCommentId && map.has(dto.parentCommentId)) {
        map.get(dto.parentCommentId)!.replies.push(dto);
      } else {
        roots.push(dto);
      }
    }

    return roots;
  }

  async createComment(
    pageId: string,
    workspaceId: string,
    actorId: string,
    input: CreateCommentInput,
  ): Promise<CommentDto> {
    const prisma = this.requireDb();

    const result = await prisma.$transaction(async (tx) => {
      const page = await tx.page.findFirst({
        where: { id: pageId, workspaceId },
        select: { id: true, title: true, isArchived: true, createdById: true, lastEditedById: true },
      });
      if (!page) {
        throw new NotFoundError('Page not found');
      }
      if (page.isArchived) {
        throw new ValidationError('Restore archived page before adding comments');
      }

      let parentAuthorId: string | null = null;
      if (input.parentCommentId) {
        const parent = await tx.comment.findFirst({
          where: { id: input.parentCommentId, pageId },
          select: { id: true, authorId: true },
        });
        if (!parent) {
          throw new NotFoundError('Parent comment was not found on this page');
        }
        parentAuthorId = parent.authorId;
      }

      if (input.blockId) {
        const block = await tx.block.findFirst({
          where: { id: input.blockId, pageId },
          select: { id: true },
        });
        if (!block) {
          throw new NotFoundError('Referenced block was not found on this page');
        }
      }

      const created = await tx.comment.create({
        data: {
          pageId,
          blockId: input.blockId ?? null,
          parentCommentId: input.parentCommentId ?? null,
          authorId: actorId,
          body: input.body,
        },
        include: {
          author: {
            select: { id: true, displayName: true, avatarUrl: true },
          },
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          actorId,
          pageId,
          action: 'COMMENT_ADDED',
          entityType: 'comment',
          entityId: created.id,
          metadata: { parentCommentId: created.parentCommentId },
        },
      });

      // Notify mentions & page collaborators
      const members = await tx.workspaceMember.findMany({
        where: { workspaceId },
        select: {
          userId: true,
          user: { select: { displayName: true } },
        },
      });

      const lowerBody = input.body.toLowerCase();
      const mentionedUserIds = new Set<string>();
      for (const m of members) {
        const handle = `@${m.user.displayName.toLowerCase()}`;
        if (m.userId !== actorId && lowerBody.includes(handle)) {
          mentionedUserIds.add(m.userId);
        }
      }

      const notifyCommentIds = new Set<string>();
      if (parentAuthorId && parentAuthorId !== actorId && !mentionedUserIds.has(parentAuthorId)) {
        notifyCommentIds.add(parentAuthorId);
      }
      if (
        page.createdById &&
        page.createdById !== actorId &&
        !mentionedUserIds.has(page.createdById)
      ) {
        notifyCommentIds.add(page.createdById);
      }

      const notificationsToInsert: Prisma.NotificationCreateManyInput[] = [];
      for (const recipientId of mentionedUserIds) {
        notificationsToInsert.push({
          recipientId,
          workspaceId,
          actorId,
          type: NotificationType.MENTION,
          title: `Mentioned you on "${page.title}"`,
          body: input.body.slice(0, 140),
          linkPath: `/workspace/${workspaceId}/pages/${pageId}`,
        });
      }
      for (const recipientId of notifyCommentIds) {
        notificationsToInsert.push({
          recipientId,
          workspaceId,
          actorId,
          type: NotificationType.COMMENT,
          title: parentAuthorId === recipientId ? `Replied on "${page.title}"` : `New comment on "${page.title}"`,
          body: input.body.slice(0, 140),
          linkPath: `/workspace/${workspaceId}/pages/${pageId}`,
        });
      }

      if (notificationsToInsert.length > 0) {
        await tx.notification.createMany({ data: notificationsToInsert });
      }

      const commentDto: CommentDto = {
        id: created.id,
        pageId: created.pageId,
        blockId: created.blockId,
        parentCommentId: created.parentCommentId,
        body: created.body,
        isResolved: created.isResolved,
        author: created.author,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
        replies: [],
      };

      return {
        comment: commentDto,
        notifyUserIds: notificationsToInsert.map((n) => n.recipientId),
      };
    });

    this.realtime.emitCommentEvent(pageId, 'comment:created', {
      pageId,
      commentId: result.comment.id,
    });
    for (const recipientId of new Set(result.notifyUserIds)) {
      this.realtime.emitNotificationNew(recipientId, { notificationCountDelta: 1 });
    }

    return result.comment;
  }

  async updateComment(
    commentId: string,
    workspaceId: string,
    actorId: string,
    actorRole: WorkspaceRole,
    input: UpdateCommentInput,
  ): Promise<CommentDto> {
    const prisma = this.requireDb();
    const updatedComment = await prisma.$transaction(async (tx) => {
      const existing = await tx.comment.findUnique({ where: { id: commentId } });
      if (!existing) {
        throw new NotFoundError('Comment not found');
      }

      const isAuthor = existing.authorId === actorId;
      if (input.body !== undefined && !isAuthor) {
        throw new ForbiddenError('Only the comment author can edit this comment');
      }
      if (
        input.isResolved !== undefined &&
        !isAuthor &&
        !hasMinimumRole(actorRole, 'EDITOR')
      ) {
        throw new ForbiddenError('Only editors or the author can resolve this thread');
      }

      const updated = await tx.comment.update({
        where: { id: commentId },
        data: {
          ...(input.body !== undefined ? { body: input.body } : {}),
          ...(input.isResolved !== undefined ? { isResolved: input.isResolved } : {}),
        },
        include: {
          author: {
            select: { id: true, displayName: true, avatarUrl: true },
          },
        },
      });

      if (input.isResolved !== undefined) {
        await tx.activityLog.create({
          data: {
            workspaceId,
            actorId,
            pageId: existing.pageId,
            action: input.isResolved ? 'COMMENT_RESOLVED' : 'COMMENT_REOPENED',
            entityType: 'comment',
            entityId: existing.id,
            metadata: {},
          },
        });
      }

      return {
        id: updated.id,
        pageId: updated.pageId,
        blockId: updated.blockId,
        parentCommentId: updated.parentCommentId,
        body: updated.body,
        isResolved: updated.isResolved,
        author: updated.author,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
        replies: [],
      };
    });

    this.realtime.emitCommentEvent(updatedComment.pageId, 'comment:updated', {
      pageId: updatedComment.pageId,
      commentId: updatedComment.id,
    });

    return updatedComment;
  }

  async deleteComment(
    commentId: string,
    workspaceId: string,
    actorId: string,
    actorRole: WorkspaceRole,
  ): Promise<void> {
    const prisma = this.requireDb();
    const deletedPageId = await prisma.$transaction(async (tx) => {
      const existing = await tx.comment.findUnique({ where: { id: commentId } });
      if (!existing) {
        throw new NotFoundError('Comment not found');
      }

      if (existing.authorId !== actorId && !hasMinimumRole(actorRole, 'ADMIN')) {
        throw new ForbiddenError('You can only delete your own comments unless you are an Admin');
      }

      await tx.comment.delete({ where: { id: commentId } });
      await tx.activityLog.create({
        data: {
          workspaceId,
          actorId,
          pageId: existing.pageId,
          action: 'COMMENT_DELETED',
          entityType: 'comment',
          entityId: commentId,
          metadata: {},
        },
      });
      return existing.pageId;
    });

    this.realtime.emitCommentEvent(deletedPageId, 'comment:deleted', {
      pageId: deletedPageId,
      commentId,
    });
  }

  // ==================== Page Version History & Restore ====================

  async listPageVersions(pageId: string): Promise<PageVersionSummaryDto[]> {
    const prisma = this.requireDb();
    const versions = await prisma.pageVersion.findMany({
      where: { pageId },
      include: {
        createdBy: {
          select: { id: true, displayName: true, avatarUrl: true },
        },
      },
      orderBy: [{ versionNumber: 'desc' }],
      take: 40,
    });

    return versions.map((v) => {
      const parsed = parseSnapshot(v.snapshot, v.title);
      return {
        id: v.id,
        pageId: v.pageId,
        versionNumber: v.versionNumber,
        title: v.title,
        blockCount: parsed.blocks.length,
        createdBy: v.createdBy,
        createdAt: v.createdAt.toISOString(),
      };
    });
  }

  async savePageSnapshot(
    pageId: string,
    workspaceId: string,
    actorId: string,
  ): Promise<PageVersionSummaryDto> {
    const prisma = this.requireDb();

    return prisma.$transaction(async (tx) => {
      const [page, blocks, latest] = await Promise.all([
        tx.page.findFirst({
          where: { id: pageId, workspaceId },
          select: { id: true, title: true, plainText: true, version: true, isArchived: true },
        }),
        tx.block.findMany({
          where: { pageId, parentBlockId: null },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        }),
        tx.pageVersion.findFirst({
          where: { pageId },
          orderBy: { versionNumber: 'desc' },
          select: { versionNumber: true },
        }),
      ]);

      if (!page) {
        throw new NotFoundError('Page not found');
      }
      if (page.isArchived) {
        throw new ValidationError('Restore archived page before saving a version snapshot');
      }

      const nextVersionNumber = Math.max(page.version, (latest?.versionNumber ?? 0) + 1);
      const doc = reconstructTiptapDocument(blocks);

      const created = await tx.pageVersion.create({
        data: {
          pageId,
          versionNumber: nextVersionNumber,
          title: page.title,
          snapshot: {
            title: page.title,
            blocks: doc.content,
            plainText: page.plainText,
          } as unknown as Prisma.InputJsonValue,
          createdById: actorId,
        },
        include: {
          createdBy: {
            select: { id: true, displayName: true, avatarUrl: true },
          },
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          actorId,
          pageId,
          action: 'PAGE_VERSION_SAVED',
          entityType: 'page_version',
          entityId: created.id,
          metadata: { versionNumber: nextVersionNumber, title: page.title },
        },
      });

      return {
        id: created.id,
        pageId: created.pageId,
        versionNumber: created.versionNumber,
        title: created.title,
        blockCount: doc.content.length,
        createdBy: created.createdBy,
        createdAt: created.createdAt.toISOString(),
      };
    });
  }

  async getPageVersionDetail(pageId: string, versionId: string): Promise<PageVersionDetailDto> {
    const prisma = this.requireDb();
    const [version, currentPage, currentBlocks] = await Promise.all([
      prisma.pageVersion.findFirst({
        where: { id: versionId, pageId },
        include: {
          createdBy: {
            select: { id: true, displayName: true, avatarUrl: true },
          },
        },
      }),
      prisma.page.findUnique({
        where: { id: pageId },
        select: { title: true },
      }),
      prisma.block.findMany({
        where: { pageId, parentBlockId: null },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
    ]);

    if (!version || !currentPage) {
      throw new NotFoundError('Page version not found');
    }

    const parsed = parseSnapshot(version.snapshot, version.title);
    const currentDoc = reconstructTiptapDocument(currentBlocks);
    const snapshotLines = extractSnapshotLines(parsed.title, parsed.blocks);
    const currentLines = extractSnapshotLines(currentPage.title, currentDoc.content);

    return {
      id: version.id,
      pageId: version.pageId,
      versionNumber: version.versionNumber,
      title: version.title,
      blockCount: parsed.blocks.length,
      createdBy: version.createdBy,
      createdAt: version.createdAt.toISOString(),
      document: {
        type: 'doc',
        content: parsed.blocks,
      },
      plainText: parsed.plainText,
      diffFromCurrent: computeLineDiff(currentLines, snapshotLines),
    };
  }

  async restorePageVersion(
    pageId: string,
    workspaceId: string,
    actorId: string,
    versionId: string,
  ): Promise<{ pageId: string; version: number; title: string; document: TiptapDocumentJson }> {
    const prisma = this.requireDb();

    const restored = await prisma.$transaction(async (tx) => {
      const [targetVersion, page, currentBlocks, latestVersion] = await Promise.all([
        tx.pageVersion.findFirst({
          where: { id: versionId, pageId },
        }),
        tx.page.findFirst({
          where: { id: pageId, workspaceId },
          select: { id: true, title: true, plainText: true, version: true, isArchived: true },
        }),
        tx.block.findMany({
          where: { pageId, parentBlockId: null },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        }),
        tx.pageVersion.findFirst({
          where: { pageId },
          orderBy: { versionNumber: 'desc' },
          select: { versionNumber: true },
        }),
      ]);

      if (!targetVersion || !page) {
        throw new NotFoundError('Page version not found');
      }
      if (page.isArchived) {
        throw new ValidationError('Restore archived page before restoring a historical version');
      }

      // Preserve pre-restore live state cleanly as a backup checkpoint
      const currentDoc = reconstructTiptapDocument(currentBlocks);
      const backupVersionNumber = Math.max(page.version, (latestVersion?.versionNumber ?? 0) + 1);
      await tx.pageVersion.create({
        data: {
          pageId,
          versionNumber: backupVersionNumber,
          title: page.title,
          snapshot: {
            title: page.title,
            blocks: currentDoc.content,
            plainText: page.plainText,
          } as unknown as Prisma.InputJsonValue,
          createdById: actorId,
        },
      });

      const parsed = parseSnapshot(targetVersion.snapshot, targetVersion.title);
      const prepared = parsed.blocks.map((node) => prepareIncomingBlock(node));

      await tx.block.deleteMany({ where: { pageId } });

      if (prepared.length > 0) {
        await tx.block.createMany({
          data: prepared.map((item, idx) => {
            const id = crypto.randomUUID();
            const storedNode: TiptapNodeJson = {
              ...item.node,
              attrs: {
                ...(item.node.attrs ?? {}),
                blockId: id,
              },
            };
            return {
              id,
              pageId,
              parentBlockId: null,
              type: item.type,
              content: storedNode as unknown as Prisma.InputJsonValue,
              sortOrder: (idx + 1) * 1000,
            };
          }),
        });
      }

      const restoredBlocks = await tx.block.findMany({
        where: { pageId, parentBlockId: null },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      });
      const restoredDoc = reconstructTiptapDocument(restoredBlocks);
      const plainText = extractPlainTextFromNodes(restoredDoc.content);

      const updatedPage = await tx.page.update({
        where: { id: pageId },
        data: {
          title: parsed.title,
          plainText,
          lastEditedById: actorId,
          version: { increment: 1 },
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          actorId,
          pageId,
          action: 'PAGE_VERSION_RESTORED',
          entityType: 'page',
          entityId: pageId,
          metadata: {
            restoredFromVersion: targetVersion.versionNumber,
            newVersion: updatedPage.version,
          },
        },
      });

      return {
        pageId,
        version: updatedPage.version,
        title: updatedPage.title,
        document: restoredDoc,
      };
    });

    await this.cache.deleteByPrefix(workspacePagesCachePrefix(workspaceId));
    this.realtime.resetPageRoom(pageId, restored.version);

    return restored;
  }

  // ==================== Notifications & Activity Feed ====================

  async listUserNotifications(
    userId: string,
    query: NotificationsQueryInput,
  ): Promise<NotificationsResponseDto> {
    const prisma = this.requireDb();
    const unreadOnly = query.unreadOnly === 'true';

    const [items, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: {
          recipientId: userId,
          ...(unreadOnly ? { isRead: false } : {}),
        },
        include: {
          actor: {
            select: { id: true, displayName: true, avatarUrl: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: query.limit,
      }),
      prisma.notification.count({
        where: { recipientId: userId, isRead: false },
      }),
    ]);

    return {
      notifications: items.map((n) => ({
        id: n.id,
        workspaceId: n.workspaceId,
        type: n.type,
        title: n.title,
        body: n.body,
        linkPath: n.linkPath,
        isRead: n.isRead,
        readAt: n.readAt ? n.readAt.toISOString() : null,
        actor: n.actor,
        createdAt: n.createdAt.toISOString(),
      })),
      unreadCount,
    };
  }

  async markNotificationRead(notificationId: string, userId: string): Promise<void> {
    const prisma = this.requireDb();
    const existing = await prisma.notification.findUnique({
      where: { id: notificationId },
      select: { id: true, recipientId: true, isRead: true },
    });
    if (!existing) {
      throw new NotFoundError('Notification not found');
    }
    if (existing.recipientId !== userId) {
      throw new ForbiddenError('Cannot modify another user notification');
    }
    if (!existing.isRead) {
      await prisma.notification.update({
        where: { id: notificationId },
        data: { isRead: true, readAt: new Date() },
      });
    }
  }

  async markAllNotificationsRead(userId: string): Promise<number> {
    const prisma = this.requireDb();
    const res = await prisma.notification.updateMany({
      where: { recipientId: userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    return res.count;
  }

  async listWorkspaceActivity(
    workspaceId: string,
    userId: string,
    workspaceRole: WorkspaceRole,
    query: ActivityQueryInput,
  ): Promise<ActivityLogDto[]> {
    const prisma = this.requireDb();

    const [logs, perms] = await Promise.all([
      prisma.activityLog.findMany({
        where: {
          workspaceId,
          ...(query.pageId ? { pageId: query.pageId } : {}),
          action: { not: 'search.executed' },
        },
        include: {
          actor: {
            select: { id: true, displayName: true, avatarUrl: true },
          },
          page: {
            select: { id: true, title: true, visibility: true, createdById: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: query.limit * 2,
      }),
      prisma.pagePermission.findMany({
        where: { userId, page: { workspaceId } },
        select: { pageId: true },
      }),
    ]);

    const permittedIds = new Set(perms.map((p) => p.pageId));

    const visibleLogs = logs.filter((log) => {
      if (!log.page) return true;
      return canUserAccessPage(log.page, userId, workspaceRole, permittedIds);
    });

    return visibleLogs.slice(0, query.limit).map((log) => ({
      id: log.id,
      workspaceId: log.workspaceId,
      pageId: log.pageId,
      pageTitle: log.page?.title ?? null,
      action: log.action,
      entityType: log.entityType,
      entityId: log.entityId,
      metadata:
        log.metadata && typeof log.metadata === 'object' && !Array.isArray(log.metadata)
          ? (log.metadata as Record<string, unknown>)
          : {},
      actor: log.actor,
      createdAt: log.createdAt.toISOString(),
    }));
  }
}
