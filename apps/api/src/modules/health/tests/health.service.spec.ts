import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { RedisService } from '../../../database/redis.service';
import { HealthService } from '../health.service';

describe('HealthService', () => {
  const configService = {
    get: jest.fn((key: string, defaultValue: string) => {
      if (key === 'APP_NAME') return 'MobiGuard API';
      if (key === 'NODE_ENV') return 'test';
      return defaultValue;
    }),
  } as unknown as ConfigService;

  it('returns ok when both PostgreSQL and Redis are healthy', async () => {
    const dataSource = {
      isInitialized: true,
      query: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    } as unknown as DataSource;
    const redisService = {
      ping: jest.fn().mockResolvedValue({ ok: true, latencyMs: 2 }),
    } as unknown as RedisService;

    const service = new HealthService(configService, dataSource, redisService);
    const result = await service.check();

    expect(result.status).toBe('ok');
    expect(result.dependencies.database.status).toBe('up');
    expect(result.dependencies.redis.status).toBe('up');
  });

  it('returns degraded when PostgreSQL query fails', async () => {
    const dataSource = {
      isInitialized: true,
      query: jest.fn().mockRejectedValue(new Error('connection refused')),
    } as unknown as DataSource;
    const redisService = {
      ping: jest.fn().mockResolvedValue({ ok: true, latencyMs: 1 }),
    } as unknown as RedisService;

    const service = new HealthService(configService, dataSource, redisService);
    const result = await service.check();

    expect(result.status).toBe('degraded');
    expect(result.dependencies.database.status).toBe('down');
    expect(result.dependencies.database.message).toBe('connection refused');
    expect(result.dependencies.redis.status).toBe('up');
  });

  it('returns degraded when Redis ping fails', async () => {
    const dataSource = {
      isInitialized: true,
      query: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    } as unknown as DataSource;
    const redisService = {
      ping: jest.fn().mockResolvedValue({
        ok: false,
        latencyMs: 5,
        error: 'ECONNREFUSED',
      }),
    } as unknown as RedisService;

    const service = new HealthService(configService, dataSource, redisService);
    const result = await service.check();

    expect(result.status).toBe('degraded');
    expect(result.dependencies.database.status).toBe('up');
    expect(result.dependencies.redis.status).toBe('down');
    expect(result.dependencies.redis.message).toBe('ECONNREFUSED');
  });

  it('returns ok for liveness probe', () => {
    const service = new HealthService(configService);
    const liveness = service.liveness();

    expect(liveness.status).toBe('ok');
    expect(typeof liveness.timestamp).toBe('string');
  });
});
