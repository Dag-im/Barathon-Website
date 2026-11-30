import type { INestApplication } from '@nestjs/common';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { json, urlencoded } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { AppConfig } from '../../config/config';
import { requestIdMiddleware } from '../utils/request-id';

export const PUBLIC_CACHE_CONTROL = 'public, s-maxage=60, stale-while-revalidate=300';
export const NO_STORE = 'no-store';
const API_PREFIX = '/api/v1';

/**
 * Cache-Control for a request path (backend-plan 6.1.5). Cacheable public GET responses are shared-cache
 * friendly; admin and auth responses are never stored. Preview is draft content and is never cached.
 */
export function cacheControlFor(method: string, path: string): string | null {
  if (path.startsWith(`${API_PREFIX}/admin/`) || path.startsWith(`${API_PREFIX}/auth/`)) return NO_STORE;
  const isGet = method === 'GET' || method === 'HEAD';
  if (isGet && path.startsWith(`${API_PREFIX}/public/`) && !path.startsWith(`${API_PREFIX}/public/preview/`)) return PUBLIC_CACHE_CONTROL;
  return null;
}

/**
 * Shared HTTP pipeline for the production server and the e2e harness: request ids before body parsing,
 * body limits, cookies, proxy trust, security headers, CORS and cache headers.
 */
export function configureHttp(app: INestApplication, config: AppConfig): void {
  app.use(requestIdMiddleware);
  app.use(json({ limit: '1mb' }));
  app.use(urlencoded({ extended: false, limit: '64kb' }));
  app.use(cookieParser());
  app.getHttpAdapter().getInstance().set('trust proxy', config.env.TRUST_PROXY);
  app.use(
    helmet({
      contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
      referrerPolicy: { policy: 'no-referrer' },
      crossOriginResourcePolicy: { policy: 'same-site' },
      hsts: config.isProduction,
    }),
  );
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.removeHeader('X-Powered-By');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    const cacheControl = cacheControlFor(_req.method, _req.path);
    if (cacheControl) res.setHeader('Cache-Control', cacheControl);
    next();
  });
  app.enableCors({
    origin: config.env.ALLOWED_ORIGINS,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id', 'ETag'],
    maxAge: 600,
  });
}
