import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addDatabaseProperty,
  addDatabaseRow,
  createWorkspaceDatabase,
  type DatabaseDetailDto,
  type DatabaseDetailQueryParams,
  deleteDatabase,
  deleteDatabaseProperty,
  deleteDatabaseRow,
  fetchDatabaseDetail,
  fetchWorkspaceDatabases,
  updateDatabase,
  updateDatabaseRow,
} from './databases.api';

export function workspaceDatabasesKey(workspaceId: string | undefined) {
  return ['workspaces', workspaceId, 'databases'] as const;
}

export function databaseDetailPrefixKey(databaseId: string | undefined) {
  return ['databases', databaseId] as const;
}

export function databaseDetailKey(
  databaseId: string | undefined,
  params?: DatabaseDetailQueryParams,
) {
  return ['databases', databaseId, params ?? {}] as const;
}

export function useWorkspaceDatabasesQuery(workspaceId: string | undefined) {
  return useQuery({
    queryKey: workspaceDatabasesKey(workspaceId),
    queryFn: () => fetchWorkspaceDatabases(workspaceId!),
    enabled: Boolean(workspaceId),
  });
}

export function useDatabaseDetailQuery(
  databaseId: string | undefined,
  params?: DatabaseDetailQueryParams,
) {
  return useQuery({
    queryKey: databaseDetailKey(databaseId, params),
    queryFn: () => fetchDatabaseDetail(databaseId!, params),
    enabled: Boolean(databaseId),
  });
}

export function useCreateDatabaseMutation(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Parameters<typeof createWorkspaceDatabase>[1]) =>
      createWorkspaceDatabase(workspaceId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: workspaceDatabasesKey(workspaceId) });
    },
  });
}

export function useUpdateDatabaseMutation(workspaceId: string, databaseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Parameters<typeof updateDatabase>[1]) => updateDatabase(databaseId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: workspaceDatabasesKey(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: databaseDetailPrefixKey(databaseId) });
    },
  });
}

export function useDeleteDatabaseMutation(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (databaseId: string) => deleteDatabase(databaseId),
    onSuccess: (_data, databaseId) => {
      void queryClient.invalidateQueries({ queryKey: workspaceDatabasesKey(workspaceId) });
      void queryClient.removeQueries({ queryKey: databaseDetailPrefixKey(databaseId) });
    },
  });
}

export function useAddPropertyMutation(workspaceId: string, databaseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Parameters<typeof addDatabaseProperty>[1]) =>
      addDatabaseProperty(databaseId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: workspaceDatabasesKey(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: databaseDetailPrefixKey(databaseId) });
    },
  });
}

export function useDeletePropertyMutation(workspaceId: string, databaseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (propertyId: string) => deleteDatabaseProperty(propertyId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: workspaceDatabasesKey(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: databaseDetailPrefixKey(databaseId) });
    },
  });
}

export function useAddRowMutation(workspaceId: string, databaseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Parameters<typeof addDatabaseRow>[1]) =>
      addDatabaseRow(databaseId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: workspaceDatabasesKey(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: databaseDetailPrefixKey(databaseId) });
    },
  });
}

export function useUpdateRowMutation(workspaceId: string, databaseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      rowId,
      cells,
      sortOrder,
    }: {
      rowId: string;
      cells?: Record<string, unknown>;
      sortOrder?: number;
    }) => updateDatabaseRow(rowId, { cells, sortOrder }),
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey: databaseDetailPrefixKey(databaseId) });
      const previous = queryClient.getQueriesData<DatabaseDetailDto>({
        queryKey: databaseDetailPrefixKey(databaseId),
      });

      queryClient.setQueriesData<DatabaseDetailDto>(
        { queryKey: databaseDetailPrefixKey(databaseId) },
        (old) => {
          if (!old) return old;
          return {
            ...old,
            rows: old.rows.map((row) =>
              row.id === variables.rowId
                ? {
                    ...row,
                    ...(variables.sortOrder !== undefined ? { sortOrder: variables.sortOrder } : {}),
                    cells: {
                      ...row.cells,
                      ...(variables.cells ?? {}),
                    } as DatabaseDetailDto['rows'][number]['cells'],
                  }
                : row,
            ),
          };
        },
      );

      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (!context?.previous) return;
      for (const [key, data] of context.previous) {
        queryClient.setQueryData(key, data);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: workspaceDatabasesKey(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: databaseDetailPrefixKey(databaseId) });
    },
  });
}

export function useDeleteRowMutation(workspaceId: string, databaseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (rowId: string) => deleteDatabaseRow(rowId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: workspaceDatabasesKey(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: databaseDetailPrefixKey(databaseId) });
    },
  });
}
