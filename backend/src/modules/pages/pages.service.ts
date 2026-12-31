import { type Page, PrismaClient } from '@prisma/client';
import { canUserAccessPage } from '../../middleware/rbac.js';
import {
  NOOP_CACHE_STORE,
  workspacePagesCacheKey,
  workspacePagesCachePrefix,
  type CacheStore,
} from '../../shared/cache/cache.service.js';
import {
  NotFoundError,
  ServiceUnavailableError,
  ValidationError,
} from '../../shared/errors/AppError.js';
import { reconstructTiptapDocument } from '../blocks/blocks.mapper.js';
import { toBlockDto } from '../blocks/blocks.service.js';
import { NOOP_REALTIME_EMITTER, type RealtimeEmitter } from '../realtime/realtime.types.js';
import type { CreatePageInput, UpdatePageInput } from './pages.schema.js';
import {
  buildBreadcrumbs,
  buildPageTree,
  collectDescendantIds,
  wouldCreateCycle,
} from './pages.tree.js';
import type {
  PageDetailDto,
  PageSummaryDto,
  WorkspacePagesPayload,
} from './pages.types.js';

const WORKSPACE_PAGES_CACHE_TTL_MS = 30_000;

export class PagesService {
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

  private toSummaryDto(page: Page, favoriteIds: ReadonlySet<string>): PageSummaryDto {
    return {
      id: page.id,
      workspaceId: page.workspaceId,
      parentId: page.parentId,
      title: page.title,
      icon: page.icon,
      coverUrl: page.coverUrl,
      visibility: page.visibility,
      sortOrder: page.sortOrder,
      version: page.version,
      isArchived: page.isArchived,
      archivedAt: page.archivedAt ? page.archivedAt.toISOString() : null,
      isFavorite: favoriteIds.has(page.id),
      lastVisitedAt: page.lastVisitedAt ? page.lastVisitedAt.toISOString() : null,
      createdAt: page.createdAt.toISOString(),
      updatedAt: page.updatedAt.toISOString(),
    };
  }

  async listArchivedPages(workspaceId: string, userId: string): Promise<PageSummaryDto[]> {
    const prisma = this.requireDb();
    const [pages, favorites, membership, perms] = await Promise.all([
      prisma.page.findMany({
        where: { workspaceId, isArchived: true },
        orderBy: [{ archivedAt: 'desc' }, { updatedAt: 'desc' }],
      }),
      prisma.favorite.findMany({
        where: { userId, page: { workspaceId } },
        select: { pageId: true },
      }),
      prisma.workspaceMember.findUnique({
        where: { workspaceId_userId: { workspaceId, userId } },
        select: { role: true },
      }),
      prisma.pagePermission.findMany({
        where: { userId, page: { workspaceId } },
        select: { pageId: true },
      }),
    ]);

    const favIds = new Set(favorites.map((f) => f.pageId));
    const permittedIds = new Set(perms.map((p) => p.pageId));
    const role = membership?.role ?? 'VIEWER';

    return pages
      .filter((p) => canUserAccessPage(p, userId, role, permittedIds))
      .map((p) => this.toSummaryDto(p, favIds));
  }

  async listWorkspacePages(workspaceId: string, userId: string): Promise<WorkspacePagesPayload> {
    const cacheKey = workspacePagesCacheKey(workspaceId, userId);
    const cached = await this.cache.get<WorkspacePagesPayload>(cacheKey);
    if (cached) {
      return cached;
    }

    const prisma = this.requireDb();

    const [pages, favoriteRows, membership, perms] = await Promise.all([
      prisma.page.findMany({
        where: { workspaceId, isArchived: false },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
      prisma.favorite.findMany({
        where: { userId, page: { workspaceId, isArchived: false } },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        select: { pageId: true },
      }),
      prisma.workspaceMember.findUnique({
        where: { workspaceId_userId: { workspaceId, userId } },
        select: { role: true },
      }),
      prisma.pagePermission.findMany({
        where: { userId, page: { workspaceId } },
        select: { pageId: true },
      }),
    ]);

    const favoriteIds = new Set(favoriteRows.map((f) => f.pageId));
    const permittedIds = new Set(perms.map((p) => p.pageId));
    const role = membership?.role ?? 'VIEWER';

    const accessiblePages = pages.filter((p) => canUserAccessPage(p, userId, role, permittedIds));
    const dtos = accessiblePages.map((p) => this.toSummaryDto(p, favoriteIds));
    const byId = new Map(dtos.map((d) => [d.id, d]));

    const favorites = favoriteRows
      .map((f) => byId.get(f.pageId))
      .filter((p): p is PageSummaryDto => p !== undefined);

    const recentVisited = [...dtos]
      .filter((p) => p.lastVisitedAt !== null)
      .sort((a, b) => (b.lastVisitedAt ?? '').localeCompare(a.lastVisitedAt ?? ''))
      .slice(0, 5);

    const recentModified = [...dtos]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 5);

    const resultPayload: WorkspacePagesPayload = {
      tree: buildPageTree(dtos),
      favorites,
      recentVisited,
      recentModified,
    };

    await this.cache.set(cacheKey, resultPayload, WORKSPACE_PAGES_CACHE_TTL_MS);
    return resultPayload;
  }

  async createPage(
    workspaceId: string,
    userId: string,
    input: CreatePageInput,
  ): Promise<PageSummaryDto> {
    const prisma = this.requireDb();
    const targetParentId = input.parentId ?? null;

    const created = await prisma.$transaction(async (tx) => {
      if (targetParentId) {
        const parent = await tx.page.findFirst({
          where: { id: targetParentId, workspaceId },
        });
        if (!parent) {
          throw new NotFoundError('Parent page was not found in this workspace');
        }
        if (parent.isArchived) {
          throw new ValidationError('Cannot create a subpage inside an archived page');
        }
      }

      const maxSibling = await tx.page.aggregate({
        where: { workspaceId, parentId: targetParentId, isArchived: false },
        _max: { sortOrder: true },
      });
      const nextSortOrder = (maxSibling._max.sortOrder ?? 0) + 1000;

      const page = await tx.page.create({
        data: {
          workspaceId,
          parentId: targetParentId,
          createdById: userId,
          lastEditedById: userId,
          title: input.title?.trim() || 'Untitled',
          icon: input.icon ?? null,
          coverUrl: input.coverUrl ?? null,
          sortOrder: nextSortOrder,
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          actorId: userId,
          pageId: page.id,
          action: 'PAGE_CREATED',
          entityType: 'page',
          entityId: page.id,
          metadata: { title: page.title, parentId: targetParentId },
        },
      });

      return page;
    });

    await this.cache.deleteByPrefix(workspacePagesCachePrefix(workspaceId));
    return this.toSummaryDto(created, new Set());
  }

  async getPageDetail(pageId: string, userId: string): Promise<PageDetailDto> {
    const prisma = this.requireDb();

    const target = await prisma.page.findUnique({ where: { id: pageId } });
    if (!target) {
      throw new NotFoundError('Page not found');
    }

    const now = new Date();
    const updatedTarget = target.isArchived
      ? target
      : await prisma.page.update({
          where: { id: pageId },
          data: { lastVisitedAt: now },
        });
    if (!target.isArchived) {
      await this.cache.del(workspacePagesCacheKey(target.workspaceId, userId));
    }

    const [workspacePages, favoriteRows, pageBlocks, membership, perms] = await Promise.all([
      prisma.page.findMany({
        where: { workspaceId: target.workspaceId, isArchived: false },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
      prisma.favorite.findMany({
        where: { userId, page: { workspaceId: target.workspaceId } },
        select: { pageId: true },
      }),
      prisma.block.findMany({
        where: { pageId, parentBlockId: null },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
      prisma.workspaceMember.findUnique({
        where: { workspaceId_userId: { workspaceId: target.workspaceId, userId } },
        select: { role: true },
      }),
      prisma.pagePermission.findMany({
        where: { userId, page: { workspaceId: target.workspaceId } },
        select: { pageId: true },
      }),
    ]);

    const favoriteIds = new Set(favoriteRows.map((f) => f.pageId));
    const permittedIds = new Set(perms.map((p) => p.pageId));
    const role = membership?.role ?? 'VIEWER';
    const pageMap = new Map<
      string,
      { id: string; parentId: string | null; title: string; icon: string | null }
    >();
    for (const p of workspacePages) {
      pageMap.set(p.id, { id: p.id, parentId: p.parentId, title: p.title, icon: p.icon });
    }
    if (!pageMap.has(updatedTarget.id)) {
      pageMap.set(updatedTarget.id, {
        id: updatedTarget.id,
        parentId: updatedTarget.parentId,
        title: updatedTarget.title,
        icon: updatedTarget.icon,
      });
    }

    const breadcrumbs = buildBreadcrumbs(updatedTarget.id, pageMap);
    const children = workspacePages
      .filter(
        (p) =>
          p.parentId === updatedTarget.id && canUserAccessPage(p, userId, role, permittedIds),
      )
      .map((p) => this.toSummaryDto(p, favoriteIds));

    return {
      ...this.toSummaryDto(updatedTarget, favoriteIds),
      breadcrumbs,
      children,
      blocks: pageBlocks.map(toBlockDto),
      document: reconstructTiptapDocument(pageBlocks),
    };
  }

  async updatePage(
    pageId: string,
    workspaceId: string,
    userId: string,
    input: UpdatePageInput,
  ): Promise<PageSummaryDto> {
    const prisma = this.requireDb();

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.page.findFirst({
        where: { id: pageId, workspaceId },
      });
      if (!existing) {
        throw new NotFoundError('Page not found');
      }
      if (existing.isArchived) {
        throw new ValidationError('Restore this page from Trash before editing it');
      }

      let nextSortOrder = input.sortOrder;

      if (input.parentId !== undefined && input.parentId !== existing.parentId) {
        if (input.parentId !== null) {
          if (input.parentId === pageId) {
            throw new ValidationError('A page cannot be moved inside itself');
          }

          const targetParent = await tx.page.findFirst({
            where: { id: input.parentId, workspaceId },
          });
          if (!targetParent) {
            throw new NotFoundError('Destination parent page was not found in this workspace');
          }
          if (targetParent.isArchived) {
            throw new ValidationError('Cannot move a page inside an archived parent');
          }

          const allWorkspacePages = await tx.page.findMany({
            where: { workspaceId },
            select: { id: true, parentId: true },
          });
          const parentMap = new Map(allWorkspacePages.map((p) => [p.id, p.parentId]));
          if (wouldCreateCycle(pageId, input.parentId, parentMap)) {
            throw new ValidationError('Cannot move a page inside its own descendant');
          }
        }

        if (nextSortOrder === undefined) {
          const maxSibling = await tx.page.aggregate({
            where: { workspaceId, parentId: input.parentId, isArchived: false },
            _max: { sortOrder: true },
          });
          nextSortOrder = (maxSibling._max.sortOrder ?? 0) + 1000;
        }
      }

      const page = await tx.page.update({
        where: { id: pageId },
        data: {
          ...(input.title !== undefined ? { title: input.title.trim() } : {}),
          ...(input.icon !== undefined ? { icon: input.icon } : {}),
          ...(input.coverUrl !== undefined ? { coverUrl: input.coverUrl } : {}),
          ...(input.parentId !== undefined ? { parentId: input.parentId } : {}),
          ...(nextSortOrder !== undefined ? { sortOrder: nextSortOrder } : {}),
          lastEditedById: userId,
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          actorId: userId,
          pageId,
          action: input.parentId !== undefined ? 'PAGE_MOVED' : 'PAGE_UPDATED',
          entityType: 'page',
          entityId: pageId,
          metadata: { fields: Object.keys(input) },
        },
      });

      return page;
    });

    const favorite = await prisma.favorite.findUnique({
      where: { userId_pageId: { userId, pageId } },
    });

    const dto = this.toSummaryDto(updated, favorite ? new Set([pageId]) : new Set());
    await this.cache.deleteByPrefix(workspacePagesCachePrefix(workspaceId));
    this.realtime.emitPageMetadataUpdated(pageId, {
      pageId,
      workspaceId,
      title: dto.title,
    });
    return dto;
  }

  async archivePage(pageId: string, workspaceId: string, userId: string): Promise<number> {
    const prisma = this.requireDb();
    const now = new Date();

    const archivedCount = await prisma.$transaction(async (tx) => {
      const target = await tx.page.findFirst({ where: { id: pageId, workspaceId } });
      if (!target) {
        throw new NotFoundError('Page not found');
      }
      if (target.isArchived) {
        return 0;
      }

      const activePages = await tx.page.findMany({
        where: { workspaceId, isArchived: false },
        select: { id: true, parentId: true },
      });

      const idsToArchive = collectDescendantIds(pageId, activePages);

      const res = await tx.page.updateMany({
        where: { id: { in: idsToArchive }, workspaceId, isArchived: false },
        data: { isArchived: true, archivedAt: now, lastEditedById: userId },
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          actorId: userId,
          pageId,
          action: 'PAGE_ARCHIVED',
          entityType: 'page',
          entityId: pageId,
          metadata: { archivedCount: res.count },
        },
      });

      return res.count;
    });

    if (archivedCount > 0) {
      await this.cache.deleteByPrefix(workspacePagesCachePrefix(workspaceId));
    }
    return archivedCount;
  }

  async restorePage(
    pageId: string,
    workspaceId: string,
    userId: string,
  ): Promise<PageSummaryDto> {
    const prisma = this.requireDb();

    const restored = await prisma.$transaction(async (tx) => {
      const target = await tx.page.findFirst({ where: { id: pageId, workspaceId } });
      if (!target) {
        throw new NotFoundError('Page not found');
      }
      if (!target.isArchived) {
        throw new ValidationError('Page is not archived');
      }

      let nextParentId = target.parentId;
      if (nextParentId) {
        const parent = await tx.page.findFirst({
          where: { id: nextParentId, workspaceId, isArchived: false },
          select: { id: true },
        });
        if (!parent) {
          // Promote to workspace root if parent is missing or still archived
          nextParentId = null;
        }
      }

      const archivedPages = await tx.page.findMany({
        where: { workspaceId, isArchived: true },
        select: { id: true, parentId: true, archivedAt: true },
      });

      const descendantIds = collectDescendantIds(pageId, archivedPages);
      const targetArchivedTime = target.archivedAt?.getTime() ?? null;
      const batchRestoreIds = archivedPages
        .filter(
          (p) =>
            p.id === pageId ||
            (descendantIds.includes(p.id) &&
              targetArchivedTime !== null &&
              p.archivedAt?.getTime() === targetArchivedTime),
        )
        .map((p) => p.id);

      await tx.page.updateMany({
        where: { id: { in: batchRestoreIds }, workspaceId },
        data: { isArchived: false, archivedAt: null, lastEditedById: userId },
      });

      const page = await tx.page.update({
        where: { id: pageId },
        data: { parentId: nextParentId, isArchived: false, archivedAt: null },
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          actorId: userId,
          pageId,
          action: 'PAGE_RESTORED',
          entityType: 'page',
          entityId: pageId,
          metadata: { restoredCount: batchRestoreIds.length, promotedToRoot: nextParentId === null },
        },
      });

      return page;
    });

    const favorite = await prisma.favorite.findUnique({
      where: { userId_pageId: { userId, pageId } },
    });

    await this.cache.deleteByPrefix(workspacePagesCachePrefix(workspaceId));
    return this.toSummaryDto(restored, favorite ? new Set([pageId]) : new Set());
  }

  async deletePagePermanently(
    pageId: string,
    workspaceId: string,
    userId: string,
  ): Promise<void> {
    const prisma = this.requireDb();

    await prisma.$transaction(async (tx) => {
      const target = await tx.page.findFirst({ where: { id: pageId, workspaceId } });
      if (!target) {
        throw new NotFoundError('Page not found');
      }
      if (!target.isArchived) {
        throw new ValidationError('Archive the page before permanently deleting it');
      }

      await tx.page.delete({ where: { id: pageId } });

      await tx.activityLog.create({
        data: {
          workspaceId,
          actorId: userId,
          action: 'PAGE_DELETED',
          entityType: 'page',
          entityId: pageId,
          metadata: { title: target.title },
        },
      });
    });

    await this.cache.deleteByPrefix(workspacePagesCachePrefix(workspaceId));
  }

  async toggleFavorite(pageId: string, userId: string): Promise<{ isFavorite: boolean }> {
    const prisma = this.requireDb();

    const page = await prisma.page.findUnique({
      where: { id: pageId },
      select: { id: true, workspaceId: true, isArchived: true },
    });
    if (!page) {
      throw new NotFoundError('Page not found');
    }
    if (page.isArchived) {
      throw new ValidationError('Cannot favorite an archived page');
    }

    const existing = await prisma.favorite.findUnique({
      where: { userId_pageId: { userId, pageId } },
    });

    if (existing) {
      await prisma.favorite.delete({ where: { id: existing.id } });
      await this.cache.del(workspacePagesCacheKey(page.workspaceId, userId));
      return { isFavorite: false };
    }

    await prisma.favorite.create({
      data: { userId, pageId },
    });
    await this.cache.del(workspacePagesCacheKey(page.workspaceId, userId));
    return { isFavorite: true };
  }
}
