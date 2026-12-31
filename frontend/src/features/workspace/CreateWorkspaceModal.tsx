import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { ApiClientError } from '../../lib/api-client';
import { cn } from '../../lib/cn';
import { useWorkspaceUiStore } from '../../stores/workspace.store';
import { useCreateWorkspaceMutation } from './useWorkspaces';
import { WORKSPACE_ICONS } from './WorkspaceIcon';

const createWorkspaceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Workspace name must be at least 2 characters')
    .max(120, 'Workspace name is too long'),
  slug: z
    .string()
    .trim()
    .refine(
      (val) => val === '' || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(val),
      'Slug may only contain lowercase letters, numbers, and hyphens',
    ),
  icon: z.string(),
  description: z.string().trim().max(300, 'Description must be 300 characters or less'),
});

type CreateWorkspaceValues = z.infer<typeof createWorkspaceSchema>;

export function CreateWorkspaceModal() {
  const navigate = useNavigate();
  const isOpen = useWorkspaceUiStore((s) => s.createModalOpen);
  const setOpen = useWorkspaceUiStore((s) => s.setCreateModalOpen);
  const createMutation = useCreateWorkspaceMutation();

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<CreateWorkspaceValues>({
    resolver: zodResolver(createWorkspaceSchema),
    defaultValues: { name: '', slug: '', icon: 'compass', description: '' },
  });

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, setOpen]);

  if (!isOpen) return null;

  const selectedIcon = watch('icon');
  const currentName = watch('name');
  const previewSlug =
    currentName
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'my-workspace';

  const onSubmit = async (values: CreateWorkspaceValues) => {
    try {
      const created = await createMutation.mutateAsync({
        name: values.name,
        ...(values.slug ? { slug: values.slug } : {}),
        icon: values.icon,
        ...(values.description ? { description: values.description } : {}),
      });
      reset();
      setOpen(false);
      navigate(`/workspace/${created.id}`);
    } catch {
      // Displayed below
    }
  };

  const serverError =
    createMutation.error instanceof ApiClientError
      ? createMutation.error.message
      : createMutation.error
        ? 'Unable to create workspace right now'
        : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-workspace-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
    >
      <Card variant="elevated" className="w-full max-w-md p-6">
        <div className="flex items-center justify-between">
          <h2 id="create-workspace-title" className="text-lg font-semibold text-ink">
            Create a workspace
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close modal"
            onClick={() => setOpen(false)}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <p className="mt-1 text-sm text-ink-secondary">
          Organize pages, members, and databases inside an isolated space.
        </p>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4" noValidate>
          {serverError && (
            <div
              role="alert"
              className="rounded-md border border-status-danger/30 bg-status-danger/10 px-3.5 py-2 text-sm text-status-danger"
            >
              {serverError}
            </div>
          )}

          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink">Workspace icon</span>
            <div className="flex gap-2">
              {WORKSPACE_ICONS.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-label={label}
                  aria-pressed={selectedIcon === id}
                  onClick={() => setValue('icon', id)}
                  className={cn(
                    'flex h-9 w-9 items-center justify-center rounded-md border transition-colors',
                    selectedIcon === id
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-line-subtle bg-canvas text-ink-secondary hover:border-line-strong',
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>

          <Input
            label="Workspace name"
            placeholder="Engineering HQ"
            error={errors.name?.message}
            {...register('name')}
          />

          <Input
            label="Custom URL slug (optional)"
            placeholder={previewSlug}
            hint={`Leave blank to auto-generate (${previewSlug}).`}
            error={errors.slug?.message}
            {...register('slug')}
          />

          <Input
            label="Description (optional)"
            placeholder="Specs, sprint tasks, and team notes"
            error={errors.description?.message}
            {...register('description')}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={createMutation.isPending}>
              Create workspace
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
