import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const { apiPrefix, logger, port } = configureApp(app);

  await app.listen(port);
  logger.log('MobiGuard API started', 'Bootstrap', {
    port,
    apiPrefix: `/${apiPrefix}`,
    swaggerPath: '/api/docs',
  });
}

void bootstrap();
