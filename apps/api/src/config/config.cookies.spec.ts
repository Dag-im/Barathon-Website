import { loadConfig } from './config';

const base = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgresql://app:strong@db:5432/barathon',
  JWT_ACCESS_SECRET: 'a7f3c9e1-5d2b-4f6a-9c8e-0b1d2e3f4a5b-xyz',
  PASSWORD_PEPPER: 'b8e4d0f2-6e3c-4a7b-8d9f-1c2e3f4a5b6c-xyz',
  ADMIN_RESET_PASSWORD: 'Quiet-Harbour-Lantern-7',
};

describe('cookie Secure flag and origins (Docker hooks)', () => {
  it('defaults to Secure only when PUBLIC_SITE_URL is https', () => {
    expect(loadConfig({ ...base, PUBLIC_SITE_URL: 'https://barathon.example' }).env.COOKIE_SECURE).toBe(true);
    expect(loadConfig({ ...base, PUBLIC_SITE_URL: 'http://localhost:4900' }).env.COOKIE_SECURE).toBe(false);
  });

  it('refuses COOKIE_SECURE=false when PUBLIC_SITE_URL starts with https', () => {
    expect(() => loadConfig({ ...base, PUBLIC_SITE_URL: 'https://barathon.example', COOKIE_SECURE: 'false' })).toThrow(/COOKIE_SECURE=false is refused/);
    expect(() => loadConfig({ ...base, NODE_ENV: 'production', PUBLIC_SITE_URL: 'https://barathon.example', COOKIE_SECURE: 'false', MINIO_SECRET_KEY: 'strong-minio-secret-1' })).toThrow(/refused/);
  });

  it('allows COOKIE_SECURE=false for plain-http local runs, including NODE_ENV=production', () => {
    const cfg = loadConfig({ ...base, NODE_ENV: 'production', PUBLIC_SITE_URL: 'http://localhost:4900', ADMIN_URL: 'http://localhost:4900', COOKIE_SECURE: 'false', MINIO_SECRET_KEY: 'strong-minio-secret-1', JWT_ACCESS_SECRET: 'a7f3c9e1-5d2b-4f6a-9c8e-0b1d2e3f4a5b-xyz' });
    expect(cfg.env.COOKIE_SECURE).toBe(false);
    expect(cfg.cookieNames.access).toBe('bt_at');
  });

  it('uses the __Host- and __Secure- prefixes only when cookies are Secure', () => {
    const cfg = loadConfig({ ...base, PUBLIC_SITE_URL: 'https://barathon.example' });
    expect(cfg.cookieNames.access).toBe('__Host-bt_at');
    expect(cfg.cookieNames.refresh).toBe('__Secure-bt_rt');
  });

  it('accepts the configured public and admin origins as well as ALLOWED_ORIGINS', () => {
    const cfg = loadConfig({
      ...base,
      PUBLIC_SITE_URL: 'http://localhost:4900/',
      ADMIN_URL: 'http://localhost:4900',
      ALLOWED_ORIGINS: 'https://www.barathon.example, http://127.0.0.1:4900',
    });
    expect(cfg.allowedOrigins).toEqual(['https://www.barathon.example', 'http://127.0.0.1:4900', 'http://localhost:4900']);
  });

  it('SEED_DEMO_CONTENT and the first-admin variables default to off and empty', () => {
    const cfg = loadConfig(base);
    expect(cfg.env.SEED_DEMO_CONTENT).toBe(false);
    expect(cfg.env.ADMIN_EMAIL).toBe('');
    expect(cfg.env.ADMIN_PASSWORD).toBe('');
    expect(loadConfig({ ...base, SEED_DEMO_CONTENT: 'true' }).env.SEED_DEMO_CONTENT).toBe(true);
  });
});
