import { z } from 'zod';

export const APP_CONFIG = Symbol('APP_CONFIG');

const bool = (def: boolean) =>
  z
    .enum(['true', 'false', '1', '0'])
    .optional()
    .transform((v) => (v === undefined ? def : v === 'true' || v === '1'));

/** A boolean that may be left unset; undefined means "derive it from the other settings". */
const optionalBool = z
  .enum(['true', 'false', '1', '0'])
  .optional()
  .transform((v) => (v === undefined ? undefined : v === 'true' || v === '1'));

const csv = (def: string) =>
  z
    .string()
    .default(def)
    .transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean));

const PLACEHOLDER = /change-me|placeholder|example\.com|^$/i;

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'silent']).default('info'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(1),
  PUBLIC_SITE_URL: z.string().url().default('http://localhost:3000'),
  ADMIN_URL: z.string().url().default('http://localhost:3000'),
  ALLOWED_ORIGINS: csv('http://localhost:3000'),
  API_PUBLIC_URL: z.string().url().default('http://localhost:3000/api/v1'),
  PUBLIC_MEDIA_BASE_URL: z.string().url().default('http://localhost:3000/media'),
  REDIRECT_ALLOWED_HOSTS: csv('localhost'),
  INTERNAL_API_KEY: z.string().default(''),

  DATABASE_URL: z.string().min(1),
  DATABASE_POOL_MAX: z.coerce.number().int().default(10),

  /** minio: production object store. memory: process-local store for development without MinIO (refused in production). */
  STORAGE_DRIVER: z.enum(['memory', 'minio']).default('minio'),
  MINIO_ENDPOINT: z.string().default('localhost'),
  MINIO_PORT: z.coerce.number().int().default(9000),
  MINIO_USE_SSL: bool(false),
  MINIO_ACCESS_KEY: z.string().default('barathon-api'),
  MINIO_SECRET_KEY: z.string().default('change-me'),
  MINIO_REGION: z.string().default('us-east-1'),
  MINIO_BUCKET_PUBLIC: z.string().default('public-media'),
  MINIO_BUCKET_PRIVATE: z.string().default('private-docs'),
  MAX_IMAGE_UPLOAD_MB: z.coerce.number().default(12),
  MAX_VIDEO_UPLOAD_MB: z.coerce.number().default(200),
  MAX_DOCUMENT_UPLOAD_MB: z.coerce.number().default(25),
  FFMPEG_PATH: z.string().default(''),

  JWT_ACCESS_SECRET: z.string().min(32),
  ACCESS_TTL_SECONDS: z.coerce.number().int().default(900),
  REFRESH_IDLE_DAYS: z.coerce.number().int().default(14),
  SESSION_ABSOLUTE_DAYS: z.coerce.number().int().default(30),
  /** Unset: true when PUBLIC_SITE_URL is https, false otherwise. false is refused for an https site. */
  COOKIE_SECURE: optionalBool,
  ALLOW_BEARER: bool(false),
  PASSWORD_PEPPER: z.string().min(32),
  ARGON2_MEMORY_KIB: z.coerce.number().int().default(65536),
  ARGON2_TIME_COST: z.coerce.number().int().default(3),
  ADMIN_RESET_PASSWORD: z.string().min(12),
  LOGIN_MAX_FAILURES: z.coerce.number().int().default(5),
  LOCKOUT_BASE_MINUTES: z.coerce.number().int().default(15),
  ADMIN_BOOTSTRAP_EMAIL: z.string().default(''),
  ADMIN_BOOTSTRAP_PASSWORD: z.string().default(''),
  /** First administrator created by `bootstrap` when no account exists. A generated password is printed once when unset. */
  ADMIN_EMAIL: z.string().default(''),
  ADMIN_PASSWORD: z.string().default(''),
  /** Publishes the Privacy Policy and Terms of Service templates and adds them to the footer legal menu when seeding. */
  SEED_DEMO_CONTENT: bool(false),

  RATE_LIMITS_ENABLED: bool(true),
  SWAGGER_ENABLED: bool(true),
  WEB_REVALIDATE_URL: z.string().default(''),
  REVALIDATE_SECRET: z.string().default(''),
  CAPTCHA_PROVIDER: z.enum(['NONE', 'TURNSTILE', 'HCAPTCHA']).default('NONE'),
  CAPTCHA_SECRET: z.string().default(''),
  SEED_ASSET_HOSTS: csv('res.cloudinary.com'),
  SEED_DOWNLOAD_TIMEOUT_MS: z.coerce.number().int().default(15000),
  MESSAGE_IP_TRUNCATE_DAYS: z.coerce.number().int().default(90),
  /** Contact messages (and their notes) older than this are purged once a day. */
  MESSAGE_RETENTION_DAYS: z.coerce.number().int().min(1).default(365),
  AUDIT_RETENTION_DAYS: z.coerce.number().int().default(365),
  TRASH_RETENTION_DAYS: z.coerce.number().int().default(30),
});

/** Parsed environment. COOKIE_SECURE is always resolved to a boolean by loadConfig. */
export type RawEnv = Omit<z.infer<typeof envSchema>, 'COOKIE_SECURE'> & { COOKIE_SECURE: boolean };

export interface AppConfig {
  env: RawEnv;
  isProduction: boolean;
  /** Exact origins allowed by CORS and the CSRF origin check: ALLOWED_ORIGINS plus the public site and admin origins. */
  allowedOrigins: string[];
  cookieNames: { access: string; refresh: string; csrf: string };
  cookiePaths: { access: string; refresh: string; csrf: string };
  accessTtlSeconds: number;
  refreshIdleMs: number;
  sessionAbsoluteMs: number;
}

/** Origin of a URL ("https://host:port"), or the trimmed input when it is not a URL. */
export function originOf(value: string): string {
  try {
    return new URL(value).origin;
  } catch {
    return value.trim().replace(/\/+$/, '');
  }
}

const HTTPS_SITE = /^https:\/\//i;

/**
 * Validates the process environment. Throws an Error listing every problem so the
 * process can refuse to start with a readable message.
 *
 * Cookie Secure: unset means "true when PUBLIC_SITE_URL is https". An explicit false is refused for an
 * https site. Plain-http local runs (the Docker local mode on http://localhost) may set false, including
 * with NODE_ENV=production, because browsers would drop Secure cookies sent over http.
 */
export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
  }
  const data = parsed.data;
  const isProduction = data.NODE_ENV === 'production';
  const siteIsHttps = HTTPS_SITE.test(data.PUBLIC_SITE_URL);

  const problems: string[] = [];
  if (data.COOKIE_SECURE === false && siteIsHttps) problems.push('COOKIE_SECURE=false is refused when PUBLIC_SITE_URL starts with https');
  const env: RawEnv = { ...data, COOKIE_SECURE: data.COOKIE_SECURE ?? siteIsHttps };

  if (isProduction) {
    const secretKeys = ['JWT_ACCESS_SECRET', 'PASSWORD_PEPPER', 'ADMIN_RESET_PASSWORD', 'MINIO_SECRET_KEY', 'REVALIDATE_SECRET'] as const;
    for (const key of secretKeys) {
      const value = env[key];
      if (PLACEHOLDER.test(value) && key !== 'REVALIDATE_SECRET') problems.push(`${key} is a placeholder value`);
    }
    if (env.ALLOW_BEARER) problems.push('ALLOW_BEARER must be false in production');
    if (env.STORAGE_DRIVER === 'memory') problems.push('STORAGE_DRIVER=memory is not allowed in production (uploads would be lost on restart)');
  }
  if (problems.length) {
    throw new Error(`Unsafe configuration:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  }

  const allowedOrigins = [...new Set([...env.ALLOWED_ORIGINS, env.PUBLIC_SITE_URL, env.ADMIN_URL].map(originOf))];
  const prefix = env.COOKIE_SECURE ? '__Host-' : '';
  const securePrefix = env.COOKIE_SECURE ? '__Secure-' : '';
  return {
    env,
    isProduction,
    allowedOrigins,
    cookieNames: {
      access: `${prefix}bt_at`,
      refresh: `${securePrefix}bt_rt`,
      csrf: `${securePrefix}bt_csrf`,
    },
    cookiePaths: {
      access: '/',
      refresh: '/api/v1/auth',
      csrf: '/',
    },
    accessTtlSeconds: env.ACCESS_TTL_SECONDS,
    refreshIdleMs: env.REFRESH_IDLE_DAYS * 86_400_000,
    sessionAbsoluteMs: env.SESSION_ABSOLUTE_DAYS * 86_400_000,
  };
}
