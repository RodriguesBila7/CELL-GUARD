import { Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type {
  HealthCheckResponse,
  ServiceDependencyHealth,
} from '@mobiguard/api-contracts';
import { RedisService } from '../../database/redis.service';

@Injectable()
export class HealthService {
  constructor(
    private readonly configService: ConfigService,
    @Optional() @InjectDataSource() private readonly dataSource?: DataSource,
    @Optional() private readonly redisService?: RedisService,
  ) {}

  async check(): Promise<HealthCheckResponse> {
    const [database, redis] = await Promise.all([
      this.checkDatabase(),
      this.checkRedis(),
    ]);

    const isHealthy = database.status === 'up' && redis.status === 'up';

    return {
      status: isHealthy ? 'ok' : 'degraded',
      service: this.configService.get<string>('APP_NAME', 'MobiGuard API'),
      version: '1.0.0',
      environment: this.configService.get<string>('NODE_ENV', 'development'),
      timestamp: new Date().toISOString(),
      uptimeSeconds: Number(process.uptime().toFixed(2)),
      dependencies: {
        database,
        redis,
      },
    };
  }

  liveness(): { status: 'ok'; timestamp: string } {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }

  private async checkDatabase(): Promise<ServiceDependencyHealth> {
    if (!this.dataSource) {
      return { status: 'not_configured', message: 'DataSource not available' };
    }

    const startedAt = Date.now();
    try {
      if (!this.dataSource.isInitialized) {
        return {
          status: 'down',
          latencyMs: Date.now() - startedAt,
          message: 'PostgreSQL connection is not initialized',
        };
      }
      await this.dataSource.query('SELECT 1');
      return {
        status: 'up',
        latencyMs: Date.now() - startedAt,
      };
    } catch (err) {
      return {
        status: 'down',
        latencyMs: Date.now() - startedAt,
        message: err instanceof Error ? err.message : 'Database check failed',
      };
    }
  }

  private async checkRedis(): Promise<ServiceDependencyHealth> {
    if (!this.redisService) {
      return { status: 'not_configured', message: 'RedisService not available' };
    }

    const result = await this.redisService.ping();
    return {
      status: result.ok ? 'up' : 'down',
      latencyMs: result.latencyMs,
      ...(result.error ? { message: result.error } : {}),
    };
  }
}
