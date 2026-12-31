import { useContext } from 'react';
import { UNSAFE_DataRouterContext, useBlocker } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';

interface UnsavedChangesPromptProps {
  isBlocked: boolean;
  onSaveAndProceed: () => Promise<boolean>;
}

function DataRouterNavigationBlocker({
  isBlocked,
  onSaveAndProceed,
}: UnsavedChangesPromptProps) {
  const blocker = useBlocker(isBlocked);

  if (blocker.state !== 'blocked') {
    return null;
  }

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="unsaved-nav-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
    >
      <Card variant="elevated" className="w-full max-w-md space-y-4 p-5">
        <div className="space-y-1.5">
          <h2 id="unsaved-nav-title" className="text-base font-semibold text-ink">
            Unsaved changes on this page
          </h2>
          <p className="text-sm text-ink-secondary">
            Your latest document edits have not finished saving. Save before leaving or discard
            unsaved changes?
          </p>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => blocker.reset()}>
            Stay & edit
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => blocker.proceed()}>
            Discard & leave
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => {
              void onSaveAndProceed().then((savedOk) => {
                if (savedOk) {
                  blocker.proceed();
                }
              });
            }}
          >
            Save & leave
          </Button>
        </div>
      </Card>
    </div>
  );
}

/**
 * Guards route transitions cleanly when running inside a React Router Data Router
 * (`createBrowserRouter` or `createMemoryRouter`) without breaking stateless `<MemoryRouter>` specs.
 */
export function UnsavedChangesPrompt(props: UnsavedChangesPromptProps) {
  const dataRouterContext = useContext(UNSAFE_DataRouterContext);
  if (!dataRouterContext) {
    return null;
  }

  return <DataRouterNavigationBlocker {...props} />;
}
