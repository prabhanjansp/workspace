import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiFetch } from '../../lib/api-client';
import { Badge } from '../ui/Badge';

export interface HealthData {
  status: 'ok' | 'degraded';
  service: string;
  environment: string;
  timestamp: string;
  uptimeSeconds: number;
  database: {
    status: 'connected' | 'disconnected' | 'not_configured';
    latencyMs: number | null;
  };
}

export function useHealthQuery() {
  return useQuery({
    queryKey: ['system', 'health'],
    queryFn: () => apiFetch<HealthData>('/health'),
    retry: false,
  });
}

export function SystemStatusPill() {
  const { data, isLoading, isError } = useHealthQuery();

  if (isLoading) {
    return (
      <Link to="/foundation" className="hidden sm:inline-flex">
        <Badge variant="neutral" dot>
          Checking API
        </Badge>
      </Link>
    );
  }

  if (isError || !data) {
    return (
      <Link to="/foundation" className="hidden sm:inline-flex">
        <Badge variant="warning" dot>
          Foundation Preview
        </Badge>
      </Link>
    );
  }

  return (
    <Link to="/foundation" className="hidden sm:inline-flex">
      <Badge variant={data.status === 'ok' ? 'success' : 'warning'} dot>
        API: {data.status === 'ok' ? 'Online' : 'Degraded'}
      </Badge>
    </Link>
  );
}
