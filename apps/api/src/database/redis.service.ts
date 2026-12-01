import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { StructuredLoggerService } from '../common/logging/structured-logger.service';

export interface RedisPingResult {
  ok: boolean;
  latencyMs: number;
  error?: string;
}

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly client: Redis;

  constructor(
    configService: ConfigService,
    private readonly logger: StructuredLoggerService,
  ) {
    const redisUrl = (
      configService.get<string>('REDIS_URL') ||
      configService.get<string>('KV_URL') ||
      ''
    ).trim();
    const password = configService.get<string>('REDIS_PASSWORD');
    const sharedOptions = {
      lazyConnect: configService.get<boolean>('REDIS_LAZY_CONNECT', true),
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: redisUrl ? 5000 : 1500,
      retryStrategy: () => null,
    };

    this.client = redisUrl
      ? new Redis(redisUrl, {
          ...sharedOptions,
          ...(redisUrl.startsWith('rediss://')
            ? { tls: { rejectUnauthorized: false } }
            : {}),
        })
      : new Redis({
          host: configService.get<string>('REDIS_HOST', 'localhost'),
          port: configService.get<number>('REDIS_PORT', 6379),
          ...(password ? { password } : {}),
          ...sharedOptions,
        });

    this.client.on('error', (err: Error) => {
      this.logger.warn('Redis client error', 'RedisService', {
        error: err.message,
      });
    });
  }

  async ping(): Promise<RedisPingResult> {
    const startedAt = Date.now();
    try {
      if (this.client.status === 'wait' || this.client.status === 'end') {
        await this.client.connect();
      }
      const response = await this.client.ping();
      return {
        ok: response === 'PONG',
        latencyMs: Date.now() - startedAt,
      };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - startedAt,
        error: err instanceof Error ? err.message : 'Unknown Redis error',
      };
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client.status === 'ready' || this.client.status === 'connect') {
      await this.client.quit();
      return;
    }
    this.client.disconnect();
  }
}
