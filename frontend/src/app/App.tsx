import { QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { SocketProvider } from '../features/realtime/SocketContext';
import { queryClient } from '../lib/query-client';
import { AppRouter } from './router';

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <SocketProvider>
          <AppRouter />
        </SocketProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
