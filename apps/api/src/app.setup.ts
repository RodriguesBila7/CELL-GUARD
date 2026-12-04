import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { HttpLoggingInterceptor } from './common/logging/http-logging.interceptor';
import {
  LogLevelName,
  StructuredLoggerService,
} from './common/logging/structured-logger.service';

export function configureApp(app: INestApplication): {
  apiPrefix: string;
  logger: StructuredLoggerService;
  port: number;
} {
  const configService = app.get(ConfigService);
  const apiPrefix = configService.get<string>('API_PREFIX', 'api/v1');
  const logLevel = configService.get<LogLevelName>('LOG_LEVEL', 'info');
  const port = configService.get<number>('PORT', 3000);
  const corsOrigin = configService.get<string>('CORS_ORIGIN', 'http://localhost:5173');

  const logger = new StructuredLoggerService(logLevel);
  app.useLogger(logger);

  const expressApp = app as unknown as Partial<NestExpressApplication>;
  expressApp.useBodyParser?.('json', { limit: '2mb' });
  expressApp.useBodyParser?.('urlencoded', { extended: true, limit: '2mb' });

  app.setGlobalPrefix(apiPrefix);
  app.enableCors({
    origin: corsOrigin
      .split(',')
      .map((origin) => origin.trim().replace(/\/$/, ''))
      .filter((origin) => origin.length > 0),
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter(logger));
  app.useGlobalInterceptors(new HttpLoggingInterceptor(logger));
  app.enableShutdownHooks();

  const swaggerConfig = new DocumentBuilder()
    .setTitle('MobiGuard Core API')
    .setDescription(
      'Enterprise Mobile Device Protection, Authorized Tracking & Recovery API',
    )
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();

  const swaggerDocument = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, swaggerDocument);

  return { apiPrefix, logger, port };
}
