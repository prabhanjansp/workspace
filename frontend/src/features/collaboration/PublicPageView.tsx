import { Globe } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { WorkSpaceEditor } from '../editor/WorkSpaceEditor';
import { PageIcon } from '../pages/PageIcon';
import { usePublicPageQuery } from './useCollaboration';

export function PublicPageView() {
  const { pageId } = useParams<{ pageId: string }>();
  const pageQuery = usePublicPageQuery(pageId);

  if (pageQuery.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-ink-secondary">
        Loading shared page...
      </div>
    );
  }

  if (pageQuery.isError || !pageQuery.data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas p-6">
        <Card className="max-w-md p-6 text-center">
          <h1 className="text-lg font-semibold text-ink">Page unavailable</h1>
          <p className="mt-2 text-sm text-ink-secondary">
            This page is private, archived, or does not have public link sharing enabled.
          </p>
          <Link to="/" className="mt-4 inline-block text-sm font-medium text-accent hover:underline">
            Go to WorkSpace
          </Link>
        </Card>
      </div>
    );
  }

  const page = pageQuery.data;

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-line-subtle bg-surface-elevated px-6 py-3">
        <div className="mx-auto flex max-w-3xl items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-ink-secondary">
            <Globe className="h-3.5 w-3.5 text-accent" />
            <span>Public read-only snapshot</span>
            <Badge variant="neutral">Read Only</Badge>
          </div>
          <Link to="/" className="text-xs font-medium text-accent hover:underline">
            WorkSpace
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-10">
        <div className="mb-6 flex items-center gap-3">
          <PageIcon icon={page.icon} className="h-7 w-7 text-accent" />
          <h1 className="text-3xl font-bold tracking-tight text-ink">{page.title}</h1>
        </div>

        <WorkSpaceEditor
          workspaceId="public"
          pageId={page.id}
          initialVersion={1}
          initialDocument={page.document}
          canEdit={false}
          onSaveDocument={async () => {
            throw new Error('Public pages are read-only');
          }}
          onReloadLatest={() => void pageQuery.refetch()}
        />
      </main>
    </div>
  );
}
