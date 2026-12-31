import type { PrismaClient } from '@prisma/client';
import { env } from '../../config/env.js';
import { assertPageRole } from '../../middleware/rbac.js';
import {
  NotFoundError,
  RateLimitError,
  ServiceUnavailableError,
} from '../../shared/errors/AppError.js';
import { chunkPageContent, computeContentHash } from './ai.chunking.js';
import {
  formatPgVectorLiteral,
  generateEmbeddings,
  tokenizeForEmbedding,
} from './ai.embeddings.js';
import {
  estimateCostUsd,
  evaluateRagGrounding,
  resolveAiProvider,
  type AiProvider,
} from './ai.provider.js';
import type {
  ExtractTasksInput,
  OrganizeInput,
  RagAskInput,
  SummarizeInput,
  WriteAssistInput,
} from './ai.schema.js';
import type {
  AiCitationDto,
  AiExtractTasksDto,
  AiIndexPageResultDto,
  AiOperation,
  AiOrganizationSuggestionDto,
  AiRagAnswerDto,
  AiSummaryDto,
  AiUsageSummaryDto,
  AiWriteAssistDto,
} from './ai.types.js';
import { ensureAiVectorInfrastructure } from './ai.vector.js';

interface RawVectorSearchRow {
  chunkId: string;
  pageId: string;
  pageTitle: string;
  content: string;
  similarity: number | string;
}

export class AiService {
  constructor(
    private readonly getPrisma: () => PrismaClient | null,
    private readonly provider: AiProvider = resolveAiProvider(),
  ) {}

  private requireDb(): PrismaClient {
    const prisma = this.getPrisma();
    if (!prisma) {
      throw new ServiceUnavailableError('Database connection is required');
    }
    return prisma;
  }

  private async startOfUtcDay(): Promise<Date> {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  }

  async enforceWorkspaceTokenQuota(prisma: PrismaClient, workspaceId: string): Promise<void> {
    const since = await this.startOfUtcDay();
    const aggregate = await prisma.aiUsageLog.aggregate({
      where: {
        workspaceId,
        createdAt: { gte: since },
      },
      _sum: {
        totalTokens: true,
      },
    });

    const used = aggregate._sum.totalTokens ?? 0;
    if (used >= env.AI_DAILY_TOKEN_LIMIT) {
      throw new RateLimitError(
        `Workspace daily AI token quota (${env.AI_DAILY_TOKEN_LIMIT.toLocaleString()} tokens) exceeded.`,
      );
    }
  }

  private async recordUsage(
    prisma: PrismaClient,
    params: {
      workspaceId: string;
      userId: string;
      operation: AiOperation;
      provider: string;
      model: string;
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
      latencyMs: number;
    },
  ): Promise<void> {
    await prisma.aiUsageLog.create({
      data: {
        workspaceId: params.workspaceId,
        userId: params.userId,
        operation: params.operation,
        provider: params.provider,
        model: params.model,
        promptTokens: params.promptTokens,
        completionTokens: params.completionTokens,
        totalTokens: params.totalTokens,
        estimatedCostUsd: estimateCostUsd(
          params.model,
          params.promptTokens,
          params.completionTokens,
        ),
        latencyMs: Math.max(0, Math.round(params.latencyMs)),
      },
    });
  }

  async indexPage(pageId: string, actorUserId?: string): Promise<AiIndexPageResultDto> {
    const prisma = this.requireDb();
    await ensureAiVectorInfrastructure(prisma);

    const page = await prisma.page.findUnique({
      where: { id: pageId },
      select: {
        id: true,
        workspaceId: true,
        title: true,
        plainText: true,
        isArchived: true,
        updatedAt: true,
      },
    });

    if (!page) {
      throw new NotFoundError('Page not found');
    }

    if (page.isArchived) {
      await prisma.pageChunk.deleteMany({ where: { pageId } });
      return { pageId, chunkCount: 0, tokensUsed: 0, skippedUnchanged: false };
    }

    const drafts = chunkPageContent(page.title, page.plainText);
    const existing = await prisma.pageChunk.findMany({
      where: { pageId },
      orderBy: { chunkIndex: 'asc' },
      select: { chunkIndex: true, contentHash: true },
    });

    const isIdentical =
      existing.length === drafts.length &&
      drafts.every((draft, i) => existing[i]?.contentHash === draft.contentHash);

    if (isIdentical) {
      return {
        pageId,
        chunkCount: drafts.length,
        tokensUsed: 0,
        skippedUnchanged: true,
      };
    }

    const started = performance.now();
    const embedded = await generateEmbeddings(drafts.map((d) => d.content));

    await prisma.$transaction(async (tx) => {
      await tx.pageChunk.deleteMany({ where: { pageId } });
      for (let i = 0; i < drafts.length; i += 1) {
        const draft = drafts[i]!;
        const vectorLiteral = formatPgVectorLiteral(embedded.vectors[i]!);
        await tx.$executeRaw`
          INSERT INTO "page_chunks" (
            "id", "workspace_id", "page_id", "chunk_index", "heading", "content",
            "token_count", "content_hash", "embedding", "created_at", "updated_at"
          )
          VALUES (
            gen_random_uuid(),
            ${page.workspaceId}::uuid,
            ${page.id}::uuid,
            ${draft.chunkIndex},
            ${draft.heading},
            ${draft.content},
            ${draft.tokenCount},
            ${draft.contentHash},
            ${vectorLiteral}::vector,
            NOW(),
            NOW()
          )
        `;
      }
    });

    if (actorUserId && embedded.tokensUsed > 0) {
      await this.recordUsage(prisma, {
        workspaceId: page.workspaceId,
        userId: actorUserId,
        operation: 'EMBED_INDEX',
        provider: embedded.provider,
        model: embedded.model,
        promptTokens: embedded.tokensUsed,
        completionTokens: 0,
        totalTokens: embedded.tokensUsed,
        latencyMs: performance.now() - started,
      });
    }

    return {
      pageId,
      chunkCount: drafts.length,
      tokensUsed: embedded.tokensUsed,
      skippedUnchanged: false,
    };
  }

  private async ensureWorkspaceChunksFresh(
    prisma: PrismaClient,
    workspaceId: string,
  ): Promise<void> {
    await ensureAiVectorInfrastructure(prisma);

    const activePages = await prisma.page.findMany({
      where: { workspaceId, isArchived: false },
      select: {
        id: true,
        title: true,
        plainText: true,
        updatedAt: true,
      },
      take: 100,
    });

    if (activePages.length === 0) return;

    const existingStats = await prisma.$queryRaw<
      Array<{ pageId: string; chunkCount: number | bigint; firstHash: string | null }>
    >`
      SELECT
        "page_id" AS "pageId",
        COUNT(*) AS "chunkCount",
        MIN(CASE WHEN "chunk_index" = 0 THEN "content_hash" ELSE NULL END) AS "firstHash"
      FROM "page_chunks"
      WHERE "workspace_id" = ${workspaceId}::uuid
      GROUP BY "page_id"
    `;

    const statMap = new Map(existingStats.map((s) => [s.pageId, s]));

    for (const p of activePages) {
      const drafts = chunkPageContent(p.title, p.plainText);
      const firstHash = drafts[0]?.contentHash ?? computeContentHash(p.title);
      const stat = statMap.get(p.id);
      if (!stat || Number(stat.chunkCount) !== drafts.length || stat.firstHash !== firstHash) {
        await this.indexPage(p.id);
      }
    }
  }

  async reindexWorkspace(workspaceId: string, userId: string): Promise<{ indexedPages: number }> {
    const prisma = this.requireDb();
    await ensureAiVectorInfrastructure(prisma);

    const pages = await prisma.page.findMany({
      where: { workspaceId, isArchived: false },
      select: { id: true },
      take: 250,
    });

    for (const p of pages) {
      await this.indexPage(p.id, userId);
    }

    return { indexedPages: pages.length };
  }

  async askWorkspace(
    workspaceId: string,
    userId: string,
    input: RagAskInput,
  ): Promise<AiRagAnswerDto> {
    const started = performance.now();
    const prisma = this.requireDb();
    await this.enforceWorkspaceTokenQuota(prisma, workspaceId);
    await this.ensureWorkspaceChunksFresh(prisma, workspaceId);

    const queryEmbedded = await generateEmbeddings([input.query]);
    const queryVectorLiteral = formatPgVectorLiteral(queryEmbedded.vectors[0]!);
    const candidateLimit = Math.max(input.topK * 4, 15);

    // Permission-enforced pgvector cosine similarity retrieval:
    // Archived Trash pages and unshared RESTRICTED pages are filtered directly inside SQL.
    const rows = await prisma.$queryRaw<RawVectorSearchRow[]>`
      SELECT
        c.id AS "chunkId",
        p.id AS "pageId",
        p.title AS "pageTitle",
        c.content,
        GREATEST(0, 1 - (c.embedding <=> ${queryVectorLiteral}::vector)) AS similarity
      FROM page_chunks c
      INNER JOIN pages p ON p.id = c.page_id
      WHERE p.workspace_id = ${workspaceId}::uuid
        AND p.is_archived = false
        AND c.embedding IS NOT NULL
        AND (
          p.visibility <> 'RESTRICTED'
          OR p.created_by_id = ${userId}::uuid
          OR EXISTS (
            SELECT 1 FROM workspace_members wm
            WHERE wm.workspace_id = p.workspace_id
              AND wm.user_id = ${userId}::uuid
              AND wm.role = 'OWNER'
          )
          OR EXISTS (
            SELECT 1 FROM page_permissions pp
            WHERE pp.page_id = p.id
              AND pp.user_id = ${userId}::uuid
          )
        )
      ORDER BY c.embedding <=> ${queryVectorLiteral}::vector ASC
      LIMIT ${candidateLimit}
    `;

    const queryTokens = new Set(tokenizeForEmbedding(input.query));
    const rescored = rows
      .map((row) => {
        const vectorSim = Number(row.similarity);
        const contentTokens = new Set(tokenizeForEmbedding(`${row.pageTitle} ${row.content}`));
        let lexicalMatches = 0;
        for (const tok of queryTokens) {
          if (contentTokens.has(tok)) lexicalMatches += 1;
        }
        const lexicalRatio = queryTokens.size > 0 ? lexicalMatches / queryTokens.size : 0;
        const combinedScore = Number((0.7 * vectorSim + 0.3 * lexicalRatio).toFixed(3));
        return {
          ...row,
          vectorSim,
          lexicalMatches,
          combinedScore,
        };
      })
      .filter((r) => {
        if (queryEmbedded.provider === 'deterministic') {
          // Hash-projection embeddings require at least 1 overlapping domain token or strong cosine similarity
          return r.lexicalMatches > 0 || r.vectorSim >= 0.45;
        }
        return r.combinedScore >= 0.25 || r.lexicalMatches > 0;
      })
      .sort((a, b) => b.combinedScore - a.combinedScore);

    // Deduplicate best chunk per page first to preserve diverse citations
    const seenPages = new Set<string>();
    const chosen: typeof rescored = [];
    for (const r of rescored) {
      if (chosen.length >= input.topK) break;
      if (!seenPages.has(r.pageId)) {
        seenPages.add(r.pageId);
        chosen.push(r);
      }
    }

    const citations: AiCitationDto[] = chosen.map((c, idx) => ({
      index: idx + 1,
      pageId: c.pageId,
      pageTitle: c.pageTitle,
      chunkId: c.chunkId,
      excerpt: c.content.replace(/\s+/g, ' ').trim().slice(0, 240),
      similarity: Number(c.combinedScore.toFixed(3)),
    }));

    const generated = await this.provider.answerRag({
      query: input.query,
      citations,
    });

    const totalTokens = queryEmbedded.tokensUsed + generated.totalTokens;
    const latencyMs = Math.round(performance.now() - started);

    await this.recordUsage(prisma, {
      workspaceId,
      userId,
      operation: 'RAG_ASK',
      provider: generated.provider,
      model: generated.model,
      promptTokens: queryEmbedded.tokensUsed + generated.promptTokens,
      completionTokens: generated.completionTokens,
      totalTokens,
      latencyMs,
    });

    return {
      query: input.query,
      answer: generated.data,
      citations,
      groundingScore: evaluateRagGrounding(generated.data, citations),
      provider: generated.provider,
      model: generated.model,
      tokensUsed: totalTokens,
      tookMs: latencyMs,
    };
  }

  private async loadAuthorizedPage(
    prisma: PrismaClient,
    pageId: string,
    userId: string,
    minimumRole: 'VIEWER' | 'EDITOR',
  ) {
    const page = await prisma.page.findUnique({
      where: { id: pageId },
      select: {
        id: true,
        workspaceId: true,
        visibility: true,
        createdById: true,
        title: true,
        plainText: true,
        isArchived: true,
      },
    });

    if (!page) {
      throw new NotFoundError('Page not found');
    }

    await assertPageRole(
      prisma,
      page,
      userId,
      minimumRole,
      minimumRole === 'EDITOR'
        ? 'Editor role is required to invoke AI writing changes on this page'
        : 'You do not have permission to access this page',
    );

    return page;
  }

  async summarizePage(
    pageId: string,
    userId: string,
    input: SummarizeInput,
  ): Promise<AiSummaryDto> {
    const started = performance.now();
    const prisma = this.requireDb();
    const page = await this.loadAuthorizedPage(prisma, pageId, userId, 'VIEWER');
    await this.enforceWorkspaceTokenQuota(prisma, page.workspaceId);

    const generated = await this.provider.summarize({
      title: page.title,
      content: page.plainText,
      mode: input.mode,
      maxPoints: input.maxPoints,
    });

    await this.recordUsage(prisma, {
      workspaceId: page.workspaceId,
      userId,
      operation: 'SUMMARIZE',
      provider: generated.provider,
      model: generated.model,
      promptTokens: generated.promptTokens,
      completionTokens: generated.completionTokens,
      totalTokens: generated.totalTokens,
      latencyMs: performance.now() - started,
    });

    return {
      pageId: page.id,
      mode: input.mode,
      summary: generated.data.summary,
      keyPoints: generated.data.keyPoints,
      decisions: generated.data.decisions,
      openQuestions: generated.data.openQuestions,
      provider: generated.provider,
      model: generated.model,
      tokensUsed: generated.totalTokens,
    };
  }

  async extractTasks(
    pageId: string,
    userId: string,
    input: ExtractTasksInput,
  ): Promise<AiExtractTasksDto> {
    const started = performance.now();
    const prisma = this.requireDb();
    const page = await this.loadAuthorizedPage(prisma, pageId, userId, 'VIEWER');
    await this.enforceWorkspaceTokenQuota(prisma, page.workspaceId);

    const generated = await this.provider.extractTasks({
      title: page.title,
      content: page.plainText,
      maxTasks: input.maxTasks,
    });

    await this.recordUsage(prisma, {
      workspaceId: page.workspaceId,
      userId,
      operation: 'EXTRACT_TASKS',
      provider: generated.provider,
      model: generated.model,
      promptTokens: generated.promptTokens,
      completionTokens: generated.completionTokens,
      totalTokens: generated.totalTokens,
      latencyMs: performance.now() - started,
    });

    return {
      pageId: page.id,
      tasks: generated.data,
      provider: generated.provider,
      model: generated.model,
      tokensUsed: generated.totalTokens,
    };
  }

  async writeAssist(
    pageId: string,
    userId: string,
    input: WriteAssistInput,
  ): Promise<AiWriteAssistDto> {
    const started = performance.now();
    const prisma = this.requireDb();
    const page = await this.loadAuthorizedPage(prisma, pageId, userId, 'EDITOR');
    await this.enforceWorkspaceTokenQuota(prisma, page.workspaceId);

    const generated = await this.provider.writeAssist({
      title: page.title,
      content: page.plainText,
      mode: input.mode,
      tone: input.tone,
      instruction: input.instruction,
      selectedText: input.selectedText,
    });

    await this.recordUsage(prisma, {
      workspaceId: page.workspaceId,
      userId,
      operation: 'WRITE_ASSIST',
      provider: generated.provider,
      model: generated.model,
      promptTokens: generated.promptTokens,
      completionTokens: generated.completionTokens,
      totalTokens: generated.totalTokens,
      latencyMs: performance.now() - started,
    });

    return {
      pageId: page.id,
      mode: input.mode,
      generatedText: generated.data.generatedText,
      paragraphs: generated.data.paragraphs,
      provider: generated.provider,
      model: generated.model,
      tokensUsed: generated.totalTokens,
    };
  }

  async suggestOrganization(
    pageId: string,
    userId: string,
    input: OrganizeInput,
  ): Promise<AiOrganizationSuggestionDto> {
    const started = performance.now();
    const prisma = this.requireDb();
    const page = await this.loadAuthorizedPage(prisma, pageId, userId, 'VIEWER');
    await this.enforceWorkspaceTokenQuota(prisma, page.workspaceId);

    // Load only non-archived candidate parent pages the user is authorized to see
    const allPages = await prisma.page.findMany({
      where: {
        workspaceId: page.workspaceId,
        isArchived: false,
        id: { not: page.id },
      },
      select: {
        id: true,
        parentId: true,
        title: true,
        plainText: true,
        visibility: true,
        createdById: true,
      },
      take: 100,
    });

    // Exclude descendants of pageId so moving never creates cycles
    const childrenByParent = new Map<string, string[]>();
    for (const p of allPages) {
      if (p.parentId) {
        const list = childrenByParent.get(p.parentId) ?? [];
        list.push(p.id);
        childrenByParent.set(p.parentId, list);
      }
    }
    const descendantIds = new Set<string>();
    const queue = [page.id];
    while (queue.length > 0) {
      const current = queue.shift()!;
      for (const childId of childrenByParent.get(current) ?? []) {
        if (!descendantIds.has(childId)) {
          descendantIds.add(childId);
          queue.push(childId);
        }
      }
    }

    const membership = await prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: { workspaceId: page.workspaceId, userId },
      },
      select: { role: true },
    });
    const perms = await prisma.pagePermission.findMany({
      where: { userId, page: { workspaceId: page.workspaceId } },
      select: { pageId: true },
    });
    const permittedSet = new Set(perms.map((p) => p.pageId));

    const candidates = allPages.filter((c) => {
      if (descendantIds.has(c.id)) return false;
      if (c.visibility !== 'RESTRICTED') return true;
      if (membership?.role === 'OWNER' || c.createdById === userId) return true;
      return permittedSet.has(c.id);
    });

    const generated = await this.provider.organizePage({
      pageId: page.id,
      title: page.title,
      content: page.plainText,
      candidates,
      maxSuggestions: input.maxSuggestions,
    });

    await this.recordUsage(prisma, {
      workspaceId: page.workspaceId,
      userId,
      operation: 'ORGANIZE',
      provider: generated.provider,
      model: generated.model,
      promptTokens: generated.promptTokens,
      completionTokens: generated.completionTokens,
      totalTokens: generated.totalTokens,
      latencyMs: performance.now() - started,
    });

    return {
      pageId: page.id,
      ...generated.data,
      provider: generated.provider,
      model: generated.model,
      tokensUsed: generated.totalTokens,
    };
  }

  async getWorkspaceUsage(workspaceId: string): Promise<AiUsageSummaryDto> {
    const prisma = this.requireDb();
    const since = await this.startOfUtcDay();

    const aggregate = await prisma.aiUsageLog.aggregate({
      where: {
        workspaceId,
        createdAt: { gte: since },
      },
      _sum: {
        totalTokens: true,
        estimatedCostUsd: true,
      },
      _count: {
        id: true,
      },
    });

    const used = aggregate._sum.totalTokens ?? 0;
    return {
      dailyLimitTokens: env.AI_DAILY_TOKEN_LIMIT,
      tokensUsedToday: used,
      remainingTokensToday: Math.max(0, env.AI_DAILY_TOKEN_LIMIT - used),
      totalRequestsToday: aggregate._count.id ?? 0,
      estimatedCostUsdToday: Number((aggregate._sum.estimatedCostUsd ?? 0).toFixed(6)),
      provider: this.provider.name,
      model: this.provider.model,
    };
  }
}
