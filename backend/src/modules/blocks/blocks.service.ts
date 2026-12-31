import crypto from 'node:crypto';
import {
  NOOP_CACHE_STORE,
  workspacePagesCachePrefix,
  type CacheStore,
} from '../../shared/cache/cache.service.js';
import { NOOP_REALTIME_EMITTER, type RealtimeEmitter } from '../realtime/realtime.types.js';
import type { Block, Prisma, PrismaClient } from '@prisma/client';
import {
  ConflictError,
  NotFoundError,
  ServiceUnavailableError,
  ValidationError,
} from '../../shared/errors/AppError.js';
import {
  extractPlainTextFromNodes,
  prepareIncomingBlock,
  reconstructTiptapDocument,
} from './blocks.mapper.js';
import type {
  CreateBlockInput,
  SyncPageContentInput,
  UpdateBlockInput,
} from './blocks.schema.js';
import type {
  BlockDto,
  PageContentPayload,
  TiptapNodeJson,
} from './blocks.types.js';

export function toBlockDto(block: Block): BlockDto {
  const raw =
    block.content && typeof block.content === 'object' && !Array.isArray(block.content)
      ? (block.content as unknown as TiptapNodeJson)
      : ({ type: 'paragraph' } as TiptapNodeJson);

  return {
    id: block.id,
    pageId: block.pageId,
    parentBlockId: block.parentBlockId,
    type: block.type,
    content: {
      ...raw,
      attrs: {
        ...(raw.attrs ?? {}),
        blockId: block.id,
      },
    },
    sortOrder: block.sortOrder,
    version: block.version,
    createdAt: block.createdAt.toISOString(),
    updatedAt: block.updatedAt.toISOString(),
  };
}

export class BlocksService {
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

  private broadcastPageSaved(
    pageId: string,
    savedByUserId: string,
    version: number,
    updatedAt = new Date().toISOString(),
  ): void {
    this.realtime.emitPageSaved(pageId, {
      pageId,
      version,
      savedByUserId,
      updatedAt,
    });
  }

  private async recalculatePageTextAndBumpVersion(
    tx: Prisma.TransactionClient,
    pageId: string,
    userId: string,
  ): Promise<number> {
    const blocks = await tx.block.findMany({
      where: { pageId, parentBlockId: null },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, content: true },
    });

    const doc = reconstructTiptapDocument(blocks);
    const plainText = extractPlainTextFromNodes(blocks.length > 0 ? doc.content : []);

    const updated = await tx.page.update({
      where: { id: pageId },
      data: {
        plainText,
        lastEditedById: userId,
        version: { increment: 1 },
      },
      select: { version: true },
    });

    return updated.version;
  }

  async getPageBlocks(pageId: string): Promise<PageContentPayload> {
    const prisma = this.requireDb();
    const page = await prisma.page.findUnique({
      where: { id: pageId },
      select: { id: true, version: true, plainText: true, updatedAt: true },
    });
    if (!page) {
      throw new NotFoundError('Page not found');
    }

    const rows = await prisma.block.findMany({
      where: { pageId, parentBlockId: null },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });

    return {
      pageId: page.id,
      version: page.version,
      plainText: page.plainText,
      updatedAt: page.updatedAt.toISOString(),
      blocks: rows.map(toBlockDto),
      document: reconstructTiptapDocument(rows),
    };
  }

  async syncPageContent(
    pageId: string,
    workspaceId: string,
    userId: string,
    input: SyncPageContentInput,
  ): Promise<PageContentPayload> {
    const prisma = this.requireDb();
    const rawNodes = input.document?.content ?? input.blocks ?? [];
    const prepared = rawNodes.map((n) => prepareIncomingBlock(n));
    const plainText = extractPlainTextFromNodes(prepared.map((b) => b.node));

    const payload = await prisma.$transaction(async (tx) => {
      const page = await tx.page.findFirst({
        where: { id: pageId, workspaceId },
        select: { id: true, title: true, version: true, isArchived: true },
      });

      if (!page) {
        throw new NotFoundError('Page not found');
      }
      if (page.isArchived) {
        throw new ValidationError('Restore this page from Trash before editing its content');
      }
      if (input.expectedVersion !== undefined && page.version !== input.expectedVersion) {
        throw new ConflictError(
          `Document version mismatch: expected ${input.expectedVersion}, found ${page.version}`,
        );
      }

      const bumpResult = await tx.page.updateMany({
        where: { id: pageId, workspaceId, version: page.version },
        data: {
          version: { increment: 1 },
          plainText,
          lastEditedById: userId,
        },
      });
      if (bumpResult.count === 0) {
        throw new ConflictError('Document was modified concurrently; please reload and retry');
      }

      const existingRows = await tx.block.findMany({
        where: { pageId, parentBlockId: null },
        select: { id: true },
      });
      const existingIds = new Set(existingRows.map((r) => r.id));
      const claimedIds = new Set<string>();

      const toUpdate: Array<{
        id: string;
        type: Block['type'];
        content: Prisma.InputJsonValue;
        sortOrder: number;
      }> = [];
      const toCreate: Array<{
        id: string;
        pageId: string;
        parentBlockId: null;
        type: Block['type'];
        content: Prisma.InputJsonValue;
        sortOrder: number;
      }> = [];

      prepared.forEach((item, index) => {
        const sortOrder = (index + 1) * 1000;
        const canReuseExisting =
          item.clientBlockId !== null &&
          existingIds.has(item.clientBlockId) &&
          !claimedIds.has(item.clientBlockId);

        const assignedId = canReuseExisting ? item.clientBlockId! : crypto.randomUUID();
        const storedNode: TiptapNodeJson = {
          ...item.node,
          attrs: {
            ...(item.node.attrs ?? {}),
            blockId: assignedId,
          },
        };

        if (canReuseExisting) {
          claimedIds.add(assignedId);
          toUpdate.push({
            id: assignedId,
            type: item.type,
            content: storedNode as unknown as Prisma.InputJsonValue,
            sortOrder,
          });
        } else {
          toCreate.push({
            id: assignedId,
            pageId,
            parentBlockId: null,
            type: item.type,
            content: storedNode as unknown as Prisma.InputJsonValue,
            sortOrder,
          });
        }
      });

      const idsToDelete = existingRows
        .map((r) => r.id)
        .filter((id) => !claimedIds.has(id));

      if (idsToDelete.length > 0) {
        await tx.block.deleteMany({
          where: { pageId, id: { in: idsToDelete } },
        });
      }

      if (toUpdate.length > 0) {
        await Promise.all(
          toUpdate.map((row) =>
            tx.block.update({
              where: { id: row.id },
              data: {
                type: row.type,
                content: row.content,
                sortOrder: row.sortOrder,
                version: { increment: 1 },
              },
            }),
          ),
        );
      }

      if (toCreate.length > 0) {
        await tx.block.createMany({
          data: toCreate,
        });
      }

      await tx.activityLog.create({
        data: {
          workspaceId,
          actorId: userId,
          pageId,
          action: 'PAGE_CONTENT_SAVED',
          entityType: 'page',
          entityId: pageId,
          metadata: { blockCount: prepared.length, version: page.version + 1 },
        },
      });

      const [updatedPage, savedRows, latestSnapshot] = await Promise.all([
        tx.page.findUniqueOrThrow({
          where: { id: pageId },
          select: { id: true, version: true, plainText: true, updatedAt: true },
        }),
        tx.block.findMany({
          where: { pageId, parentBlockId: null },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        }),
        tx.pageVersion.findFirst({
          where: { pageId },
          orderBy: { versionNumber: 'desc' },
          select: { versionNumber: true, createdAt: true },
        }),
      ]);

      const reconstructedDoc = reconstructTiptapDocument(savedRows);
      const shouldCreateCheckpoint =
        !latestSnapshot || Date.now() - latestSnapshot.createdAt.getTime() >= 30_000;

      if (shouldCreateCheckpoint) {
        const snapshotVersion = Math.max(
          updatedPage.version,
          (latestSnapshot?.versionNumber ?? 0) + 1,
        );
        await tx.pageVersion.create({
          data: {
            pageId,
            versionNumber: snapshotVersion,
            title: page.title,
            snapshot: {
              title: page.title,
              blocks: reconstructedDoc.content,
              plainText: updatedPage.plainText,
            } as unknown as Prisma.InputJsonValue,
            createdById: userId,
          },
        });
      }

      return {
        pageId: updatedPage.id,
        version: updatedPage.version,
        plainText: updatedPage.plainText,
        updatedAt: updatedPage.updatedAt.toISOString(),
        blocks: savedRows.map(toBlockDto),
        document: reconstructedDoc,
      };
    });

    this.broadcastPageSaved(payload.pageId, userId, payload.version, payload.updatedAt);
    await this.cache.deleteByPrefix(workspacePagesCachePrefix(workspaceId));

    return payload;
  }

  async createBlock(
    pageId: string,
    workspaceId: string,
    userId: string,
    input: CreateBlockInput,
  ): Promise<{ block: BlockDto; version: number }> {
    const prisma = this.requireDb();
    const mapped = prepareIncomingBlock(input.node);

    const payload = await prisma.$transaction(async (tx) => {
      const page = await tx.page.findFirst({
        where: { id: pageId, workspaceId },
        select: { id: true, isArchived: true },
      });
      if (!page) {
        throw new NotFoundError('Page not found');
      }
      if (page.isArchived) {
        throw new ValidationError('Restore this page from Trash before adding blocks');
      }

      let sortOrder = input.sortOrder;
      if (sortOrder === undefined) {
        const siblings = await tx.block.findMany({
          where: { pageId, parentBlockId: null },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          select: { id: true, sortOrder: true },
        });

        if (input.afterBlockId) {
          const anchorIdx = siblings.findIndex((b) => b.id === input.afterBlockId);
          if (anchorIdx < 0) {
            throw new NotFoundError('Anchor block not found on this page');
          }
          const current = siblings[anchorIdx]!;
          const next = siblings[anchorIdx + 1];
          sortOrder = next
            ? (current.sortOrder + next.sortOrder) / 2
            : current.sortOrder + 1000;
        } else {
          const last = siblings[siblings.length - 1];
          sortOrder = (last?.sortOrder ?? 0) + 1000;
        }
      }

      const id = crypto.randomUUID();
      const storedNode: TiptapNodeJson = {
        ...mapped.node,
        attrs: {
          ...(mapped.node.attrs ?? {}),
          blockId: id,
        },
      };

      const created = await tx.block.create({
        data: {
          id,
          pageId,
          parentBlockId: null,
          type: mapped.type,
          content: storedNode as unknown as Prisma.InputJsonValue,
          sortOrder,
        },
      });

      const version = await this.recalculatePageTextAndBumpVersion(tx, pageId, userId);

      return { block: toBlockDto(created), version };
    });

    this.broadcastPageSaved(pageId, userId, payload.version);
    return payload;
  }

  async updateBlock(
    blockId: string,
    pageId: string,
    workspaceId: string,
    userId: string,
    input: UpdateBlockInput,
  ): Promise<{ block: BlockDto; version: number }> {
    const prisma = this.requireDb();
    const mapped = input.node ? prepareIncomingBlock(input.node) : null;

    const payload = await prisma.$transaction(async (tx) => {
      const existing = await tx.block.findFirst({
        where: { id: blockId, pageId, page: { workspaceId } },
        include: { page: { select: { isArchived: true } } },
      });
      if (!existing) {
        throw new NotFoundError('Block not found');
      }
      if (existing.page.isArchived) {
        throw new ValidationError('Restore the page from Trash before editing blocks');
      }

      const storedNode: TiptapNodeJson | undefined = mapped
        ? {
            ...mapped.node,
            attrs: {
              ...(mapped.node.attrs ?? {}),
              blockId: existing.id,
            },
          }
        : undefined;

      const updated = await tx.block.update({
        where: { id: existing.id },
        data: {
          ...(mapped && storedNode
            ? {
                type: mapped.type,
                content: storedNode as unknown as Prisma.InputJsonValue,
              }
            : {}),
          ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
          version: { increment: 1 },
        },
      });

      const version = await this.recalculatePageTextAndBumpVersion(tx, pageId, userId);

      return { block: toBlockDto(updated), version };
    });

    this.broadcastPageSaved(pageId, userId, payload.version);
    return payload;
  }

  async deleteBlock(
    blockId: string,
    pageId: string,
    workspaceId: string,
    userId: string,
  ): Promise<{ deletedBlockId: string; version: number }> {
    const prisma = this.requireDb();

    const payload = await prisma.$transaction(async (tx) => {
      const existing = await tx.block.findFirst({
        where: { id: blockId, pageId, page: { workspaceId } },
        include: { page: { select: { isArchived: true } } },
      });
      if (!existing) {
        throw new NotFoundError('Block not found');
      }
      if (existing.page.isArchived) {
        throw new ValidationError('Restore the page from Trash before deleting blocks');
      }

      await tx.block.delete({ where: { id: existing.id } });
      const version = await this.recalculatePageTextAndBumpVersion(tx, pageId, userId);

      return { deletedBlockId: existing.id, version };
    });

    this.broadcastPageSaved(pageId, userId, payload.version);
    return payload;
  }
}
