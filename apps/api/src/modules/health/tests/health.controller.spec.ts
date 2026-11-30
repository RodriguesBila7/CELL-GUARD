import { Response } from 'express';
import { HealthController } from '../health.controller';
import { HealthService } from '../health.service';

describe('HealthController', () => {
  it('keeps HTTP 200 status when dependencies are healthy', async () => {
    const healthService = {
      check: jest.fn().mockResolvedValue({
        status: 'ok',
        service: 'MobiGuard API',
        version: '1.0.0',
        environment: 'test',
        timestamp: '2026-11-28T20:00:00.000Z',
        uptimeSeconds: 1,
        dependencies: {
          database: { status: 'up', latencyMs: 1 },
          redis: { status: 'up', latencyMs: 1 },
        },
      }),
    } as unknown as HealthService;

    const controller = new HealthController(healthService);
    const res = { status: jest.fn() } as unknown as Response;

    const result = await controller.check(res);
    expect(result.status).toBe('ok');
    expect(res.status).not.toHaveBeenCalled();
  });

  it('sets HTTP 503 status when health is degraded', async () => {
    const healthService = {
      check: jest.fn().mockResolvedValue({
        status: 'degraded',
        service: 'MobiGuard API',
        version: '1.0.0',
        environment: 'test',
        timestamp: '2026-11-28T20:00:00.000Z',
        uptimeSeconds: 1,
        dependencies: {
          database: { status: 'down', message: 'not connected' },
          redis: { status: 'up', latencyMs: 1 },
        },
      }),
    } as unknown as HealthService;

    const controller = new HealthController(healthService);
    const res = { status: jest.fn() } as unknown as Response;

    const result = await controller.check(res);
    expect(result.status).toBe('degraded');
    expect(res.status).toHaveBeenCalledWith(503);
  });
});
