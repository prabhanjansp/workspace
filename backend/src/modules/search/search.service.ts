import type { PrismaClient } from '@prisma/client';
import { canUserAccessPage } from '../../middleware/rbac.js';
import { ServiceUnavailableError } from '../../shared/errors/AppError.js';
import { normalizeStoredCellValue, parsePropertyOptions } from '../databases/databases.validation.js';
import { ensureFtsInfrastructure } from './search.fts.js';
import {
  buildFallbackSnippet,
  computeTextMatchScore,
  escapeSqlLikePattern,
  HEADLINE_MARK_END,
  HEADLINE_MARK_START,
  parseHeadlineTokens,
} from './search.ranking.js';
import type { SearchQueryInput, SearchSuggestionsQueryInput } from './search.schema.js';
import type {
  DatabaseRowSearchResultDto,
  DatabaseSearchResultDto,
  PageSearchResultDto,
  SearchCategory,
  SearchResponseDto,
  SearchResultItemDto,
  SearchSuggestionsResponseDto,
  WorkspaceSearchResultDto,
} from './search.types.js';

interface RawPageSearchRow {
  id: string;
  title: string;
  icon: string | null;
  isArchived: boolean;
  updatedAt: Date;
  rank: number | string;
  headline: string;
}

function toSafeSnippetParts(headline: string, fallbackSource: string, query: string) {
  const parsed = parseHeadlineTokens(headline);
  if (parsed.some((p) => p.highlighted)) {
    return parsed;
  }
  const fallback = buildFallbackSnippet(fallbackSource, query);
  return fallback.length > 0 ? fallback : parsed;
}

export class SearchService {
  constructor(private readonly getPrisma: () => PrismaClient | null) {}

  private requireDb(): PrismaClient {
    const prisma = this.getPrisma();
    if (!prisma) {
      throw new ServiceUnavailableError('Database connection is required');
    }
    return prisma;
  }

  private async searchPages(
    prisma: PrismaClient,
    workspaceId: string,
    userId: string,
    query: string,
    limit: number,
    includeArchived: boolean,
  ): Promise<PageSearchResultDto[]> {
    const likePattern = `%${escapeSqlLikePattern(query)}%`;

    const rows = await prisma.$queryRaw<RawPageSearchRow[]>`
      WITH q AS (
        SELECT websearch_to_tsquery('english', ${query}) AS tsq
      )
      SELECT
        p.id,
        p.title,
        p.icon,
        p.is_archived AS "isArchived",
        p.updated_at AS "updatedAt",
        (
          ts_rank_cd(
            COALESCE(
              p.search_vector,
              setweight(to_tsvector('english', COALESCE(p.title, '')), 'A') ||
              setweight(to_tsvector('english', COALESCE(p.plain_text, '')), 'B')
            ),
            q.tsq
          )
          + CASE WHEN p.title ILIKE ${likePattern} ESCAPE '\' THEN 0.25 ELSE 0 END
        ) AS rank,
        ts_headline(
          'english',
          CASE
            WHEN NULLIF(BTRIM(p.plain_text), '') IS NOT NULL THEN p.title || ' — ' || p.plain_text
            ELSE p.title
          END,
          q.tsq,
          ${`StartSel=${HEADLINE_MARK_START}, StopSel=${HEADLINE_MARK_END}, MaxFragments=2, MaxWords=20, MinWords=6`}
        ) AS headline
      FROM pages p
      CROSS JOIN q
      WHERE p.workspace_id = ${workspaceId}::uuid
        AND (${includeArchived}::boolean = true OR p.is_archived = false)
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
        AND (
          p.search_vector @@ q.tsq
          OR (
            p.search_vector IS NULL
            AND (
              setweight(to_tsvector('english', COALESCE(p.title, '')), 'A') ||
              setweight(to_tsvector('english', COALESCE(p.plain_text, '')), 'B')
            ) @@ q.tsq
          )
          OR p.title ILIKE ${likePattern} ESCAPE '\'
          OR p.plain_text ILIKE ${likePattern} ESCAPE '\'
        )
      ORDER BY rank DESC, p.updated_at DESC
      LIMIT ${limit};
    `;

    return rows.map((row) => ({
      kind: 'page' as const,
      id: row.id,
      workspaceId,
      title: row.title,
      icon: row.icon,
      snippet: toSafeSnippetParts(row.headline, row.title, query),
      rank: Number(Number(row.rank).toFixed(4)),
      isArchived: row.isArchived,
      updatedAt: row.updatedAt.toISOString(),
    }));
  }

  private async searchDatabases(
    prisma: PrismaClient,
    workspaceId: string,
    query: string,
    limit: number,
  ): Promise<DatabaseSearchResultDto[]> {
    const candidates = await prisma.database.findMany({
      where: {
        workspaceId,
        OR: [
          { title: { contains: query, mode: 'insensitive' } },
          { description: { contains: query, mode: 'insensitive' } },
        ],
      },
      orderBy: { updatedAt: 'desc' },
      take: limit,
    });

    return candidates
      .map((db) => {
        const titleScore = computeTextMatchScore(db.title, query, true);
        const descScore = db.description ? computeTextMatchScore(db.description, query, false) : 0;
        const rank = Math.max(titleScore, descScore);
        const snippetText = db.description || db.title;
        return {
          kind: 'database' as const,
          id: db.id,
          workspaceId,
          title: db.title,
          description: db.description,
          defaultView: db.defaultView,
          snippet: buildFallbackSnippet(snippetText, query),
          rank: rank > 0 ? rank : 0.35,
          updatedAt: db.updatedAt.toISOString(),
        };
      })
      .sort((a, b) => b.rank - a.rank);
  }

  private async searchDatabaseRecords(
    prisma: PrismaClient,
    workspaceId: string,
    query: string,
    limit: number,
    includeArchived: boolean,
  ): Promise<DatabaseRowSearchResultDto[]> {
    const [rows, members] = await Promise.all([
      prisma.databaseRow.findMany({
        where: {
          database: { workspaceId },
          ...(includeArchived ? {} : { isArchived: false }),
        },
        include: {
          database: { select: { id: true, title: true } },
          cells: {
            include: { property: true },
          },
        },
        orderBy: { updatedAt: 'desc' },
        take: 400,
      }),
      prisma.workspaceMember.findMany({
        where: { workspaceId },
        select: { userId: true, user: { select: { displayName: true } } },
      }),
    ]);

    const memberNames = new Map(members.map((m) => [m.userId, m.user.displayName]));
    const matched: DatabaseRowSearchResultDto[] = [];

    for (const row of rows) {
      let primaryTitle = 'Untitled row';
      let bestScore = 0;
      let bestPropName = '';
      let bestText = '';

      for (const cell of row.cells) {
        const val = normalizeStoredCellValue(cell.value);
        if (val === null) continue;

        const opts = parsePropertyOptions(cell.property.options);
        const choiceMap = new Map((opts.choices ?? []).map((c) => [c.id, c.label]));

        let displayVal = '';
        if (Array.isArray(val)) {
          displayVal = val.map((id) => choiceMap.get(id) ?? id).join(', ');
        } else if (typeof val === 'string') {
          if (cell.property.type === 'PERSON') {
            displayVal = memberNames.get(val) ?? val;
          } else {
            displayVal = choiceMap.get(val) ?? val;
          }
        } else {
          displayVal = String(val);
        }

        if (cell.property.isPrimary && displayVal.trim()) {
          primaryTitle = displayVal.trim();
        }

        const score = computeTextMatchScore(displayVal, query, cell.property.isPrimary);
        if (score > bestScore) {
          bestScore = score;
          bestPropName = cell.property.name;
          bestText = displayVal;
        }
      }

      if (bestScore > 0) {
        matched.push({
          kind: 'record',
          rowId: row.id,
          databaseId: row.database.id,
          databaseTitle: row.database.title,
          workspaceId,
          title: primaryTitle,
          matchedProperty: bestPropName,
          snippet: buildFallbackSnippet(`${bestPropName}: ${bestText}`, query),
          rank: bestScore,
          updatedAt: row.updatedAt.toISOString(),
        });
      }
    }

    return matched.sort((a, b) => b.rank - a.rank).slice(0, limit);
  }

  private async searchWorkspaceInfo(
    prisma: PrismaClient,
    workspaceId: string,
    query: string,
    limit: number,
  ): Promise<WorkspaceSearchResultDto[]> {
    const [workspace, members] = await Promise.all([
      prisma.workspace.findUnique({
        where: { id: workspaceId },
        select: { id: true, name: true, slug: true, settings: true },
      }),
      prisma.workspaceMember.findMany({
        where: { workspaceId },
        include: {
          user: { select: { id: true, displayName: true, email: true } },
        },
      }),
    ]);

    const items: WorkspaceSearchResultDto[] = [];

    if (workspace) {
      const settingsObj =
        workspace.settings && typeof workspace.settings === 'object' && !Array.isArray(workspace.settings)
          ? (workspace.settings as Record<string, unknown>)
          : {};
      const desc = typeof settingsObj.description === 'string' ? settingsObj.description : '';
      const combined = `${workspace.name} ${workspace.slug} ${desc}`.trim();
      const score = Math.max(
        computeTextMatchScore(workspace.name, query, true),
        desc ? computeTextMatchScore(desc, query, false) : 0,
      );

      if (score > 0) {
        items.push({
          kind: 'workspace',
          id: `ws-${workspace.id}`,
          workspaceId,
          title: workspace.name,
          subtitle: 'Workspace overview & settings',
          href: `/workspace/${workspaceId}`,
          snippet: buildFallbackSnippet(desc || combined, query),
          rank: score,
        });
      }
    }

    for (const member of members) {
      const score = Math.max(
        computeTextMatchScore(member.user.displayName, query, true),
        computeTextMatchScore(member.role, query, false),
      );
      if (score > 0) {
        items.push({
          kind: 'workspace',
          id: member.id,
          workspaceId,
          title: member.user.displayName,
          subtitle: `Workspace member · ${member.role}`,
          href: `/workspace/${workspaceId}/settings`,
          snippet: buildFallbackSnippet(`${member.user.displayName} (${member.role})`, query),
          rank: score,
        });
      }
    }

    return items.sort((a, b) => b.rank - a.rank).slice(0, limit);
  }

  async searchWorkspace(
    workspaceId: string,
    userId: string,
    input: SearchQueryInput,
  ): Promise<SearchResponseDto> {
    const prisma = this.requireDb();
    await ensureFtsInfrastructure(prisma);

    const startedAt = Date.now();
    const includeArchived = input.includeArchived === 'true';
    const type: SearchCategory = input.type;
    const limit = input.limit;

    const [pages, databases, records, workspaceHits] = await Promise.all([
      type === 'all' || type === 'pages'
        ? this.searchPages(prisma, workspaceId, userId, input.q, limit, includeArchived)
        : Promise.resolve([]),
      type === 'all' || type === 'databases'
        ? this.searchDatabases(prisma, workspaceId, input.q, limit)
        : Promise.resolve([]),
      type === 'all' || type === 'records'
        ? this.searchDatabaseRecords(prisma, workspaceId, input.q, limit, includeArchived)
        : Promise.resolve([]),
      type === 'all' || type === 'workspace'
        ? this.searchWorkspaceInfo(prisma, workspaceId, input.q, limit)
        : Promise.resolve([]),
    ]);

    const merged: SearchResultItemDto[] = [
      ...pages,
      ...databases,
      ...records,
      ...workspaceHits,
    ]
      .sort((a, b) => b.rank - a.rank)
      .slice(0, limit);

    if (input.recordHistory === 'true') {
      await prisma.activityLog.create({
        data: {
          workspaceId,
          actorId: userId,
          action: 'search.executed',
          entityType: 'search',
          entityId: workspaceId,
          metadata: {
            query: input.q,
            type,
            resultCount: merged.length,
          },
        },
      });
    }

    return {
      query: input.q,
      type,
      results: merged,
      counts: {
        total: merged.length,
        pages: pages.length,
        databases: databases.length,
        records: records.length,
        workspace: workspaceHits.length,
      },
      tookMs: Math.max(1, Date.now() - startedAt),
    };
  }

  async recordSearchHistory(
    workspaceId: string,
    userId: string,
    query: string,
    type: SearchCategory = 'all',
  ): Promise<{ query: string; searchedAt: string }> {
    const prisma = this.requireDb();
    const created = await prisma.activityLog.create({
      data: {
        workspaceId,
        actorId: userId,
        action: 'search.executed',
        entityType: 'search',
        entityId: workspaceId,
        metadata: { query, type },
      },
    });
    return {
      query,
      searchedAt: created.createdAt.toISOString(),
    };
  }

  async getSuggestions(
    workspaceId: string,
    userId: string,
    input: SearchSuggestionsQueryInput,
  ): Promise<SearchSuggestionsResponseDto> {
    const prisma = this.requireDb();
    const prefix = input.q.trim().toLowerCase();

    const [historyLogs, pages, databases, membership, perms] = await Promise.all([
      prisma.activityLog.findMany({
        where: {
          workspaceId,
          actorId: userId,
          action: 'search.executed',
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      prisma.page.findMany({
        where: {
          workspaceId,
          isArchived: false,
          ...(prefix ? { title: { contains: prefix, mode: 'insensitive' } } : {}),
        },
        select: {
          id: true,
          title: true,
          icon: true,
          visibility: true,
          createdById: true,
          updatedAt: true,
        },
        orderBy: [{ lastVisitedAt: 'desc' }, { updatedAt: 'desc' }],
        take: 15,
      }),
      prisma.database.findMany({
        where: {
          workspaceId,
          ...(prefix ? { title: { contains: prefix, mode: 'insensitive' } } : {}),
        },
        include: {
          _count: { select: { rows: { where: { isArchived: false } } } },
        },
        orderBy: { updatedAt: 'desc' },
        take: 5,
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

    const role = membership?.role ?? 'VIEWER';
    const permittedIds = new Set(perms.map((p) => p.pageId));
    const accessiblePages = pages
      .filter((p) => canUserAccessPage(p, userId, role, permittedIds))
      .slice(0, 5);

    const seenQueries = new Set<string>();
    const recentSearches: Array<{ query: string; searchedAt: string }> = [];

    for (const log of historyLogs) {
      const meta =
        log.metadata && typeof log.metadata === 'object' && !Array.isArray(log.metadata)
          ? (log.metadata as Record<string, unknown>)
          : {};
      const qVal = typeof meta.query === 'string' ? meta.query.trim() : '';
      if (!qVal) continue;
      const lower = qVal.toLowerCase();
      if (seenQueries.has(lower)) continue;
      if (prefix && !lower.includes(prefix)) continue;
      seenQueries.add(lower);
      recentSearches.push({
        query: qVal,
        searchedAt: log.createdAt.toISOString(),
      });
      if (recentSearches.length >= 6) break;
    }

    return {
      recentSearches,
      suggestedPages: accessiblePages.map((p) => ({
        id: p.id,
        title: p.title,
        icon: p.icon,
        updatedAt: p.updatedAt.toISOString(),
      })),
      suggestedDatabases: databases.map((db) => ({
        id: db.id,
        title: db.title,
        defaultView: db.defaultView,
        rowCount: db._count.rows,
      })),
    };
  }

  async clearSearchHistory(workspaceId: string, userId: string): Promise<number> {
    const prisma = this.requireDb();
    const deleted = await prisma.activityLog.deleteMany({
      where: {
        workspaceId,
        actorId: userId,
        action: 'search.executed',
      },
    });
    return deleted.count;
  }
}
