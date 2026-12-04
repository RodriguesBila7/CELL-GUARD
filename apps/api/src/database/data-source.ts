import 'reflect-metadata';
import { existsSync } from 'fs';
import { resolve } from 'path';
import { config as loadEnv } from 'dotenv';
import { DataSource, DataSourceOptions } from 'typeorm';

for (const candidate of [
  resolve(process.cwd(), '../../.env'),
  resolve(process.cwd(), '.env'),
]) {
  if (existsSync(candidate)) {
    loadEnv({ path: candidate });
  }
}

export function buildDataSourceOptions(
  env: NodeJS.ProcessEnv = process.env,
  preferUnpooled = false,
): DataSourceOptions {
  const databaseUrl = (
    (preferUnpooled ? env.DATABASE_URL_UNPOOLED : undefined)?.trim() ||
    env.DATABASE_URL?.trim() ||
    env.POSTGRES_URL?.trim() ||
    ''
  );
  const isCompiled = __filename.endsWith('.js');
  const ext = isCompiled ? '.js' : '.ts';
  const useSsl =
    env.DB_SSL === 'true' ||
    Boolean(
      databaseUrl &&
        !databaseUrl.includes('localhost') &&
        !databaseUrl.includes('127.0.0.1'),
    );

  return {
    type: 'postgres',
    ...(databaseUrl
      ? { url: databaseUrl }
      : {
          host: env.DB_HOST ?? 'localhost',
          port: Number(env.DB_PORT ?? 5432),
          username: env.DB_USER ?? 'mobiguard',
          password: env.DB_PASSWORD ?? '',
          database: env.DB_NAME ?? 'mobiguard',
        }),
    ssl: useSsl ? { rejectUnauthorized: false } : false,
    extra: env.VERCEL ? { max: 5, idleTimeoutMillis: 15000 } : undefined,
    synchronize: false,
    migrationsTransactionMode: 'each',
    logging: env.NODE_ENV === 'development',
    entities: [`${__dirname}/../modules/**/*.entity${ext}`],
    migrations: [`${__dirname}/migrations/*${ext}`],
  };
}

export const AppDataSource = new DataSource(
  buildDataSourceOptions(process.env, true),
);
