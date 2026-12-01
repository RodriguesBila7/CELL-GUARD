import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { StructuredLoggerService } from '../common/logging/structured-logger.service';
import { buildDataSourceOptions } from './data-source';
import { RedisService } from './redis.service';

@Global()
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        ...buildDataSourceOptions({
          NODE_ENV: configService.get<string>('NODE_ENV', 'development'),
          DATABASE_URL:
            configService.get<string>('DATABASE_URL') ||
            configService.get<string>('POSTGRES_URL', ''),
          VERCEL: process.env.VERCEL,
          DB_HOST: configService.get<string>('DB_HOST', 'localhost'),
          DB_PORT: String(configService.get<number>('DB_PORT', 5432)),
          DB_USER: configService.get<string>('DB_USER', 'mobiguard'),
          DB_PASSWORD: configService.get<string>('DB_PASSWORD', ''),
          DB_NAME: configService.get<string>('DB_NAME', 'mobiguard'),
          DB_SSL: String(configService.get<boolean>('DB_SSL', false)),
        }),
        autoLoadEntities: true,
        retryAttempts: configService.get<boolean>('DB_LAZY_CONNECT', false)
          ? 0
          : 3,
      }),
      dataSourceFactory: async (options) => {
        const dataSource = new DataSource(options!);
        if (process.env.DB_LAZY_CONNECT === 'true') {
          return dataSource;
        }
        return dataSource.initialize();
      },
    }),
  ],
  providers: [StructuredLoggerService, RedisService],
  exports: [TypeOrmModule, StructuredLoggerService, RedisService],
})
export class DatabaseModule {}
