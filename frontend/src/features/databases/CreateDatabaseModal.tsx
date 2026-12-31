import { zodResolver } from '@hookform/resolvers/zod';
import { Kanban, Table2, X } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { ApiClientError } from '../../lib/api-client';
import { cn } from '../../lib/cn';
import { useCreateDatabaseMutation } from './useDatabases';

const createDatabaseFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Database title is required')
    .max(120, 'Database title must be 120 characters or less'),
  description: z.string().trim().max(500, 'Description must be 500 characters or less'),
  defaultView: z.enum(['table', 'kanban']),
});

type CreateDatabaseValues = z.infer<typeof createDatabaseFormSchema>;

interface CreateDatabaseModalProps {
  workspaceId: string;
  isOpen: boolean;
  onClose: () => void;
}

export function CreateDatabaseModal({ workspaceId, isOpen, onClose }: CreateDatabaseModalProps) {
  const navigate = useNavigate();
  const createMutation = useCreateDatabaseMutation(workspaceId);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<CreateDatabaseValues>({
    resolver: zodResolver(createDatabaseFormSchema),
    defaultValues: {
      title: '',
      description: '',
      defaultView: 'table',
    },
  });

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const selectedView = watch('defaultView');

  const onSubmit = async (values: CreateDatabaseValues) => {
    try {
      const created = await createMutation.mutateAsync({
        title: values.title,
        ...(values.description ? { description: values.description } : {}),
        defaultView: values.defaultView,
      });
      reset();
      onClose();
      navigate(`/workspace/${workspaceId}/databases/${created.database.id}`);
    } catch {
      // Displayed via serverError below
    }
  };

  const serverError =
    createMutation.error instanceof ApiClientError
      ? createMutation.error.message
      : createMutation.error
        ? 'Unable to create database right now'
        : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-database-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-xs"
    >
      <Card className="w-full max-w-md border border-line-subtle bg-canvas p-6 shadow-md">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="create-database-title" className="text-lg font-semibold text-ink">
            Create database
          </h2>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="rounded-md p-1 text-ink-secondary hover:bg-surface-hover hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="space-y-4">
          <Input
            label="Database title"
            placeholder="Sprint Tasks, Product Roadmap, CRM..."
            error={errors.title?.message}
            {...register('title')}
          />

          <Input
            label="Description (optional)"
            placeholder="Track engineering milestones, owners, and due dates"
            error={errors.description?.message}
            {...register('description')}
          />

          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-ink">Default layout</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setValue('defaultView', 'table')}
                className={cn(
                  'flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors',
                  selectedView === 'table'
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-line-subtle bg-surface-elevated text-ink-secondary hover:text-ink',
                )}
              >
                <Table2 className="h-4 w-4" />
                Table view
              </button>
              <button
                type="button"
                onClick={() => setValue('defaultView', 'kanban')}
                className={cn(
                  'flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors',
                  selectedView === 'kanban'
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-line-subtle bg-surface-elevated text-ink-secondary hover:text-ink',
                )}
              >
                <Kanban className="h-4 w-4" />
                Kanban board
              </button>
            </div>
          </div>

          {serverError && (
            <p role="alert" className="text-xs font-medium text-status-danger">
              {serverError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Creating...' : 'Create database'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
