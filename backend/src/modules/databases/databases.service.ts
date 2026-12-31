import { Prisma, type PrismaClient } from '@prisma/client';
import {
  ConflictError,
  NotFoundError,
  ServiceUnavailableError,
  ValidationError,
} from '../../shared/errors/AppError.js';
import type {
  CreateDatabaseInput,
  CreateDatabasePropertyInput,
  CreateDatabaseRowInput,
  DatabaseDetailQuery,
  UpdateDatabaseInput,
  UpdateDatabasePropertyInput,
  UpdateDatabaseRowInput,
} from './databases.schema.js';
import {
  DEFAULT_DATABASE_PROPERTIES,
  DEFAULT_STATUS_CHOICES,
  type CellScalarValue,
  type DatabaseDetailDto,
  type DatabasePropertyDto,
  type DatabasePropertyOptions,
  type DatabaseRowDto,
  type DatabaseSummaryDto,
} from './databases.types.js';
import {
  compareDatabaseRows,
  matchesPropertyFilter,
  matchesSearchQuery,
  normalizeStoredCellValue,
  parsePropertyOptions,
  validateAndNormalizeCellValue,
} from './databases.validation.js';

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
  );
}

function toDatabasePropertyDto(prop: {
  id: string;
  databaseId: string;
  name: string;
  type: DatabasePropertyDto['type'];
  options: Prisma.JsonValue;
  sortOrder: number;
  isPrimary: boolean;
  createdAt: Date;
  updatedAt: Date;
}): DatabasePropertyDto {
  return {
    id: prop.id,
    databaseId: prop.databaseId,
    name: prop.name,
    type: prop.type,
    options: parsePropertyOptions(prop.options),
    sortOrder: prop.sortOrder,
    isPrimary: prop.isPrimary,
    createdAt: prop.createdAt,
    updatedAt: prop.updatedAt,
  };
}

function toDatabaseRowDto(row: {
  id: string;
  databaseId: string;
  createdById: string | null;
  sortOrder: number;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
  cells: Array<{ propertyId: string; value: Prisma.JsonValue }>;
}): DatabaseRowDto {
  const cells: Record<string, CellScalarValue> = {};
  for (const cell of row.cells) {
    cells[cell.propertyId] = normalizeStoredCellValue(cell.value);
  }
  return {
    id: row.id,
    databaseId: row.databaseId,
    createdById: row.createdById,
    sortOrder: row.sortOrder,
    isArchived: row.isArchived,
    cells,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toPrismaJsonValue(value: CellScalarValue): Prisma.InputJsonValue | typeof Prisma.JsonNull {
  return value === null ? Prisma.JsonNull : value;
}

function toViewConfigRecord(raw: Prisma.JsonValue): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return {};
}

export class DatabasesService {
  constructor(private readonly getPrisma: () => PrismaClient | null) {}

  private requireDb(): PrismaClient {
    const prisma = this.getPrisma();
    if (!prisma) {
      throw new ServiceUnavailableError('Database connection is required');
    }
    return prisma;
  }

  private async validateCellEntries(
    tx: Prisma.TransactionClient,
    workspaceId: string,
    properties: DatabasePropertyDto[],
    incomingCells: Record<string, unknown>,
  ): Promise<Array<{ propertyId: string; value: CellScalarValue }>> {
    const entries = Object.entries(incomingCells);
    if (entries.length === 0) {
      return [];
    }

    const propMap = new Map(properties.map((p) => [p.id, p]));
    let workspaceMemberIds: Set<string> | undefined;

    for (const [propertyId, rawVal] of entries) {
      const prop = propMap.get(propertyId);
      if (!prop) {
        throw new ValidationError(`Property "${propertyId}" does not belong to this database`);
      }
      if (prop.type === 'PERSON' && rawVal !== null && rawVal !== undefined && rawVal !== '') {
        if (!workspaceMemberIds) {
          const members = await tx.workspaceMember.findMany({
            where: { workspaceId },
            select: { userId: true },
          });
          workspaceMemberIds = new Set(members.map((m) => m.userId));
        }
      }
    }

    return entries.map(([propertyId, rawVal]) => {
      const prop = propMap.get(propertyId)!;
      const normalized = validateAndNormalizeCellValue(prop, rawVal, workspaceMemberIds);
      return { propertyId, value: normalized };
    });
  }

  async listWorkspaceDatabases(workspaceId: string): Promise<DatabaseSummaryDto[]> {
    const prisma = this.requireDb();
    const databases = await prisma.database.findMany({
      where: { workspaceId },
      include: {
        _count: {
          select: {
            properties: true,
            rows: { where: { isArchived: false } },
          },
        },
      },
      orderBy: [{ updatedAt: 'desc' }, { createdAt: 'asc' }],
    });

    return databases.map((db) => ({
      id: db.id,
      workspaceId: db.workspaceId,
      pageId: db.pageId,
      title: db.title,
      description: db.description,
      defaultView: db.defaultView,
      viewConfig: toViewConfigRecord(db.viewConfig),
      propertyCount: db._count.properties,
      rowCount: db._count.rows,
      createdAt: db.createdAt,
      updatedAt: db.updatedAt,
    }));
  }

  async createDatabase(
    workspaceId: string,
    userId: string,
    input: CreateDatabaseInput,
  ): Promise<DatabaseDetailDto> {
    const prisma = this.requireDb();

    if (input.pageId) {
      const page = await prisma.page.findFirst({
        where: { id: input.pageId, workspaceId },
        select: { id: true, isArchived: true },
      });
      if (!page) {
        throw new NotFoundError('Target page was not found in this workspace');
      }
      if (page.isArchived) {
        throw new ValidationError('Cannot attach a database to an archived page');
      }
    }

    const templateProps = input.properties
      ? input.properties.map((p, idx) => ({
          name: p.name,
          type: p.type,
          isPrimary: Boolean(
            input.properties?.some((item) => item.isPrimary) ? p.isPrimary : idx === 0,
          ),
          sortOrder: idx,
          options:
            p.options ??
            (p.type === 'STATUS' ? ({ choices: DEFAULT_STATUS_CHOICES } as DatabasePropertyOptions) : {}),
        }))
      : DEFAULT_DATABASE_PROPERTIES;

    if (templateProps.filter((p) => p.isPrimary).length !== 1) {
      throw new ValidationError('A database must have exactly one primary property');
    }

    try {
      const created = await prisma.$transaction(async (tx) => {
        const database = await tx.database.create({
          data: {
            workspaceId,
            pageId: input.pageId ?? null,
            title: input.title,
            description: input.description ?? null,
            defaultView: input.defaultView ?? 'table',
            viewConfig: {},
          },
        });

        const createdProps = [];
        for (const prop of templateProps) {
          const inserted = await tx.databaseProperty.create({
            data: {
              databaseId: database.id,
              name: prop.name,
              type: prop.type,
              isPrimary: prop.isPrimary,
              sortOrder: prop.sortOrder,
              options: prop.options as Prisma.InputJsonValue,
            },
          });
          createdProps.push(inserted);
        }

        await tx.activityLog.create({
          data: {
            workspaceId,
            actorId: userId,
            action: 'database.created',
            entityType: 'database',
            entityId: database.id,
            metadata: { title: database.title },
          },
        });

        return { database, properties: createdProps };
      });

      return {
        database: {
          id: created.database.id,
          workspaceId: created.database.workspaceId,
          pageId: created.database.pageId,
          title: created.database.title,
          description: created.database.description,
          defaultView: created.database.defaultView,
          viewConfig: toViewConfigRecord(created.database.viewConfig),
          createdAt: created.database.createdAt,
          updatedAt: created.database.updatedAt,
        },
        properties: created.properties.map(toDatabasePropertyDto),
        rows: [],
        totalRows: 0,
        filteredRows: 0,
      };
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictError(
          input.pageId
            ? 'This page already hosts a database or has duplicate property names'
            : 'Duplicate database property names are not allowed',
        );
      }
      throw error;
    }
  }

  async getDatabaseDetail(
    databaseId: string,
    query: DatabaseDetailQuery,
  ): Promise<DatabaseDetailDto> {
    const prisma = this.requireDb();
    const includeArchived = query.includeArchived === 'true';

    const db = await prisma.database.findUnique({
      where: { id: databaseId },
      include: {
        properties: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        },
        rows: {
          where: includeArchived ? undefined : { isArchived: false },
          include: { cells: true },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        },
      },
    });

    if (!db) {
      throw new NotFoundError('Database not found');
    }

    const properties = db.properties.map(toDatabasePropertyDto);
    const propertyMap = new Map(properties.map((p) => [p.id, p]));

    let filterProperty: DatabasePropertyDto | undefined;
    if (query.filterPropertyId) {
      filterProperty = propertyMap.get(query.filterPropertyId);
      if (!filterProperty) {
        throw new ValidationError('Filter property does not belong to this database');
      }
    }

    const sortBy = query.sortBy ?? 'sortOrder';
    let sortProperty: DatabasePropertyDto | undefined;
    if (sortBy !== 'sortOrder' && sortBy !== 'createdAt' && sortBy !== 'updatedAt') {
      sortProperty = propertyMap.get(sortBy);
      if (!sortProperty) {
        throw new ValidationError('Sort property does not belong to this database');
      }
    }

    const allRows = db.rows.map(toDatabaseRowDto);
    const totalRows = allRows.length;

    let filtered = allRows;
    if (query.q && query.q.trim()) {
      filtered = filtered.filter((row) => matchesSearchQuery(row, properties, query.q!));
    }

    if (filterProperty) {
      const operator = query.filterOperator ?? 'eq';
      filtered = filtered.filter((row) =>
        matchesPropertyFilter(row, filterProperty, operator, query.filterValue),
      );
    }

    const sorted = [...filtered].sort((a, b) =>
      compareDatabaseRows(a, b, sortBy, query.sortOrder ?? 'asc', sortProperty),
    );

    return {
      database: {
        id: db.id,
        workspaceId: db.workspaceId,
        pageId: db.pageId,
        title: db.title,
        description: db.description,
        defaultView: db.defaultView,
        viewConfig: toViewConfigRecord(db.viewConfig),
        createdAt: db.createdAt,
        updatedAt: db.updatedAt,
      },
      properties,
      rows: sorted,
      totalRows,
      filteredRows: sorted.length,
    };
  }

  async updateDatabase(
    databaseId: string,
    workspaceId: string,
    userId: string,
    input: UpdateDatabaseInput,
  ) {
    const prisma = this.requireDb();
    const updated = await prisma.$transaction(async (tx) => {
      const db = await tx.database.update({
        where: { id: databaseId },
        data: {
          title: input.title,
          description: input.description,
          defaultView: input.defaultView,
          viewConfig: input.viewConfig as Prisma.InputJsonValue | undefined,
        },
        include: {
          _count: {
            select: {
              properties: true,
              rows: { where: { isArchived: false } },
            },
          },
        },
      });

      await tx.activityLog.create({
        data: {
          workspaceId,
          actorId: userId,
          action: 'database.updated',
          entityType: 'database',
          entityId: db.id,
          metadata: { title: db.title, defaultView: db.defaultView },
        },
      });

      return db;
    });

    return {
      id: updated.id,
      workspaceId: updated.workspaceId,
      pageId: updated.pageId,
      title: updated.title,
      description: updated.description,
      defaultView: updated.defaultView,
      viewConfig: toViewConfigRecord(updated.viewConfig),
      propertyCount: updated._count.properties,
      rowCount: updated._count.rows,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    };
  }

  async deleteDatabase(databaseId: string, workspaceId: string, userId: string): Promise<void> {
    const prisma = this.requireDb();
    await prisma.$transaction(async (tx) => {
      const existing = await tx.database.findUnique({
        where: { id: databaseId },
        select: { id: true, title: true },
      });
      if (!existing) {
        throw new NotFoundError('Database not found');
      }

      await tx.database.delete({ where: { id: databaseId } });
      await tx.activityLog.create({
        data: {
          workspaceId,
          actorId: userId,
          action: 'database.deleted',
          entityType: 'database',
          entityId: databaseId,
          metadata: { title: existing.title },
        },
      });
    });
  }

  async addProperty(
    databaseId: string,
    workspaceId: string,
    userId: string,
    input: CreateDatabasePropertyInput,
  ): Promise<DatabasePropertyDto> {
    const prisma = this.requireDb();

    try {
      const created = await prisma.$transaction(async (tx) => {
        let sortOrder = input.sortOrder;
        if (sortOrder === undefined) {
          const maxProp = await tx.databaseProperty.aggregate({
            where: { databaseId },
            _max: { sortOrder: true },
          });
          sortOrder = (maxProp._max.sortOrder ?? -1) + 1;
        }

        const options: DatabasePropertyOptions =
          input.options ?? (input.type === 'STATUS' ? { choices: DEFAULT_STATUS_CHOICES } : {});

        const prop = await tx.databaseProperty.create({
          data: {
            databaseId,
            name: input.name,
            type: input.type,
            options: options as Prisma.InputJsonValue,
            sortOrder,
            isPrimary: false,
          },
        });

        await tx.database.update({
          where: { id: databaseId },
          data: { updatedAt: new Date() },
        });

        await tx.activityLog.create({
          data: {
            workspaceId,
            actorId: userId,
            action: 'database.property_added',
            entityType: 'database',
            entityId: databaseId,
            metadata: { propertyId: prop.id, name: prop.name, type: prop.type },
          },
        });

        return prop;
      });

      return toDatabasePropertyDto(created);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictError(`Property "${input.name}" already exists in this database`);
      }
      throw error;
    }
  }

  async updateProperty(
    propertyId: string,
    databaseId: string,
    userId: string,
    input: UpdateDatabasePropertyInput,
  ): Promise<DatabasePropertyDto> {
    const prisma = this.requireDb();

    try {
      const updated = await prisma.$transaction(async (tx) => {
        const existing = await tx.databaseProperty.findUnique({
          where: { id: propertyId },
          select: { id: true, type: true, isPrimary: true },
        });
        if (!existing) {
          throw new NotFoundError('Database property not found');
        }

        if (existing.isPrimary && input.type && input.type !== 'TEXT') {
          throw new ValidationError('Primary title property must remain TEXT type');
        }

        if (input.type && input.type !== existing.type) {
          await tx.databaseCell.deleteMany({
            where: { propertyId },
          });
        }

        const prop = await tx.databaseProperty.update({
          where: { id: propertyId },
          data: {
            name: input.name,
            type: input.type,
            options: input.options as Prisma.InputJsonValue | undefined,
            sortOrder: input.sortOrder,
          },
        });

        await tx.database.update({
          where: { id: databaseId },
          data: { updatedAt: new Date() },
        });

        return prop;
      });

      void userId;
      return toDatabasePropertyDto(updated);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictError(`Property "${input.name}" already exists in this database`);
      }
      throw error;
    }
  }

  async deleteProperty(
    propertyId: string,
    databaseId: string,
    workspaceId: string,
    userId: string,
  ): Promise<void> {
    const prisma = this.requireDb();
    await prisma.$transaction(async (tx) => {
      const existing = await tx.databaseProperty.findUnique({
        where: { id: propertyId },
        select: { id: true, name: true, isPrimary: true },
      });
      if (!existing) {
        throw new NotFoundError('Database property not found');
      }
      if (existing.isPrimary) {
        throw new ValidationError('Cannot delete the primary title property');
      }

      await tx.databaseProperty.delete({ where: { id: propertyId } });
      await tx.database.update({
        where: { id: databaseId },
        data: { updatedAt: new Date() },
      });
      await tx.activityLog.create({
        data: {
          workspaceId,
          actorId: userId,
          action: 'database.property_deleted',
          entityType: 'database',
          entityId: databaseId,
          metadata: { propertyId, name: existing.name },
        },
      });
    });
  }

  async addRow(
    databaseId: string,
    workspaceId: string,
    userId: string,
    input: CreateDatabaseRowInput,
  ): Promise<DatabaseRowDto> {
    const prisma = this.requireDb();

    const created = await prisma.$transaction(async (tx) => {
      const rawProps = await tx.databaseProperty.findMany({
        where: { databaseId },
        orderBy: { sortOrder: 'asc' },
      });
      const properties = rawProps.map(toDatabasePropertyDto);

      const cellEntries = await this.validateCellEntries(
        tx,
        workspaceId,
        properties,
        input.cells ?? {},
      );

      let sortOrder = input.sortOrder;
      if (sortOrder === undefined) {
        const maxRow = await tx.databaseRow.aggregate({
          where: { databaseId },
          _max: { sortOrder: true },
        });
        sortOrder = (maxRow._max.sortOrder ?? -1) + 1;
      }

      const row = await tx.databaseRow.create({
        data: {
          databaseId,
          createdById: userId,
          sortOrder,
          cells: {
            create: cellEntries.map((entry) => ({
              propertyId: entry.propertyId,
              value: toPrismaJsonValue(entry.value),
            })),
          },
        },
        include: { cells: true },
      });

      await tx.database.update({
        where: { id: databaseId },
        data: { updatedAt: new Date() },
      });

      return row;
    });

    return toDatabaseRowDto(created);
  }

  async updateRow(
    rowId: string,
    databaseId: string,
    workspaceId: string,
    input: UpdateDatabaseRowInput,
  ): Promise<DatabaseRowDto> {
    const prisma = this.requireDb();

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.databaseRow.findUnique({
        where: { id: rowId },
        select: { id: true },
      });
      if (!existing) {
        throw new NotFoundError('Database row not found');
      }

      if (input.cells) {
        const rawProps = await tx.databaseProperty.findMany({
          where: { databaseId },
        });
        const properties = rawProps.map(toDatabasePropertyDto);
        const cellEntries = await this.validateCellEntries(tx, workspaceId, properties, input.cells);

        for (const entry of cellEntries) {
          const jsonVal = toPrismaJsonValue(entry.value);
          await tx.databaseCell.upsert({
            where: {
              rowId_propertyId: {
                rowId,
                propertyId: entry.propertyId,
              },
            },
            create: {
              rowId,
              propertyId: entry.propertyId,
              value: jsonVal,
            },
            update: {
              value: jsonVal,
            },
          });
        }
      }

      const row = await tx.databaseRow.update({
        where: { id: rowId },
        data: {
          sortOrder: input.sortOrder,
          isArchived: input.isArchived,
          updatedAt: new Date(),
        },
        include: { cells: true },
      });

      await tx.database.update({
        where: { id: databaseId },
        data: { updatedAt: new Date() },
      });

      return row;
    });

    return toDatabaseRowDto(updated);
  }

  async deleteRow(
    rowId: string,
    databaseId: string,
    workspaceId: string,
    userId: string,
  ): Promise<void> {
    const prisma = this.requireDb();
    await prisma.$transaction(async (tx) => {
      const existing = await tx.databaseRow.findUnique({
        where: { id: rowId },
        select: { id: true },
      });
      if (!existing) {
        throw new NotFoundError('Database row not found');
      }

      await tx.databaseRow.delete({ where: { id: rowId } });
      await tx.database.update({
        where: { id: databaseId },
        data: { updatedAt: new Date() },
      });
      await tx.activityLog.create({
        data: {
          workspaceId,
          actorId: userId,
          action: 'database.row_deleted',
          entityType: 'database',
          entityId: databaseId,
          metadata: { rowId },
        },
      });
    });
  }
}
