export type DependencyStatus = 'up' | 'down' | 'not_configured';

export interface ServiceDependencyHealth {
  status: DependencyStatus;
  latencyMs?: number;
  message?: string;
}

export interface HealthCheckResponse {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  environment: string;
  timestamp: string;
  uptimeSeconds: number;
  dependencies: {
    database: ServiceDependencyHealth;
    redis: ServiceDependencyHealth;
  };
}
