// QA helper: boots the built API (apps/api/dist) exactly like main.ts, but swaps the MinIO driver
// for the in-memory driver so upload flows can be exercised without MinIO.
// Usage (cwd apps/api so .env is loaded): node ../../docs/qa/scripts/api-memory.js
process.chdir(__dirname + '/../../../apps/api');
const root = process.cwd() + '/dist';
require(process.cwd() + '/node_modules/dotenv/config');
require(process.cwd() + '/node_modules/reflect-metadata');
const { NestFactory } = require(process.cwd() + '/node_modules/@nestjs/core');
const { Logger } = require(process.cwd() + '/node_modules/nestjs-pino');
const helmet = require(process.cwd() + '/node_modules/helmet');
const cookieParser = require(process.cwd() + '/node_modules/cookie-parser');
const { json, urlencoded } = require(process.cwd() + '/node_modules/express');
const { SwaggerModule, DocumentBuilder } = require(process.cwd() + '/node_modules/@nestjs/swagger');
const { AppModule } = require(root + '/app.module');
const { loadConfig } = require(root + '/config/config');
const { StorageService } = require(root + '/storage/storage.service');
const { MemoryStorageDriver } = require(root + '/storage/memory.driver');
(async () => {
  const config = loadConfig();
  const app = await NestFactory.create(AppModule, { bufferLogs: true, bodyParser: false });
  app.useLogger(app.get(Logger));
  app.get(StorageService).setDriver(new MemoryStorageDriver());
  app.setGlobalPrefix('api/v1', { exclude: ['api/docs', 'api/docs-json', 'api/v1/openapi.json'] });
  app.use(json({ limit: '1mb' }));
  app.use(urlencoded({ extended: false, limit: '64kb' }));
  app.use(cookieParser());
  app.getHttpAdapter().getInstance().set('trust proxy', config.env.TRUST_PROXY);
  app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } }, referrerPolicy: { policy: 'no-referrer' }, crossOriginResourcePolicy: { policy: 'same-site' }, hsts: config.isProduction }));
  app.enableCors({ origin: config.env.ALLOWED_ORIGINS, credentials: true, methods: ['GET','POST','PATCH','PUT','DELETE'], allowedHeaders: ['Content-Type','X-CSRF-Token','X-Request-Id'], exposedHeaders: ['X-Request-Id','ETag'], maxAge: 600 });
  const doc = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('x').setVersion('1').build());
  SwaggerModule.setup('api/docs', app, doc, { jsonDocumentUrl: 'api/v1/openapi.json' });
  await app.listen(config.env.PORT, '0.0.0.0');
  console.log('QA API (memory storage) listening on', config.env.PORT);
})();
