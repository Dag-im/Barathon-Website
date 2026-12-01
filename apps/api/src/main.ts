import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { AppConfig } from './config/config';
import { loadConfig } from './config/config';
import { configureHttp } from './common/http/configure-http';
import { StorageService } from './storage/storage.service';

async function bootstrap(): Promise<void> {
  const config: AppConfig = loadConfig();
  const app = await NestFactory.create(AppModule, { bufferLogs: true, bodyParser: false });
  app.useLogger(app.get(Logger));
  app.setGlobalPrefix('api/v1', { exclude: ['api/docs', 'api/docs-json', 'api/v1/openapi.json', 'media/*path'] });
  configureHttp(app, config);
  app.enableShutdownHooks();

  if (config.env.SWAGGER_ENABLED) {
    const doc = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle('Barathon Trading API').setVersion('0.1.0').addCookieAuth('bt_at').build(),
    );
    SwaggerModule.setup('api/docs', app, doc, { jsonDocumentUrl: 'api/v1/openapi.json' });
  }

  await app.listen(config.env.PORT, '0.0.0.0');
  app.get(Logger).log(`API listening on :${config.env.PORT}`);
  // Buckets are created in the background so a MinIO that starts later does not stop the API (see /health/ready).
  void app.get(StorageService).ensureBucketsWithRetry();
}

void bootstrap();
