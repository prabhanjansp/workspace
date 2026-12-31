import { QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { queryClient } from '../lib/query-client';
import { AppRouter } from './router';

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AppRouter />
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
