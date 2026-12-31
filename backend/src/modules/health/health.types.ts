export type DatabaseHealthStatus = 'connected' | 'disconnected' | 'not_configured';

export interface DatabaseCheckResult {
  status: DatabaseHealthStatus;
  latencyMs: number | null;
}

export interface HealthCheckPayload {
  status: 'ok' | 'degraded';
  service: string;
  environment: string;
  timestamp: string;
  uptimeSeconds: number;
  database: DatabaseCheckResult;
}

export type DatabaseHealthChecker = () => Promise<DatabaseCheckResult>;
