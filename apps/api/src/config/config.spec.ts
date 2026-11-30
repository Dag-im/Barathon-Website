import { loadConfig } from './config';

const production = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://app:strong@db:5432/barathon',
  JWT_ACCESS_SECRET: 'a7f3c9e1-5d2b-4f6a-9c8e-0b1d2e3f4a5b-xyz',
  PASSWORD_PEPPER: 'b8e4d0f2-6e3c-4a7b-8d9f-1c2e3f4a5b6c-xyz',
  ADMIN_RESET_PASSWORD: 'Quiet-Harbour-Lantern-7',
  MINIO_SECRET_KEY: 'minio-secret-value-7f1e9a3b',
  COOKIE_SECURE: 'true',
};

describe('loadConfig storage driver', () => {
  it('defaults to MinIO and accepts the memory driver outside production', () => {
    expect(loadConfig({ ...production, NODE_ENV: 'development' }).env.STORAGE_DRIVER).toBe('minio');
    expect(loadConfig({ ...production, NODE_ENV: 'development', STORAGE_DRIVER: 'memory' }).env.STORAGE_DRIVER).toBe('memory');
  });

  it('refuses the memory driver when NODE_ENV is production', () => {
    expect(() => loadConfig({ ...production, STORAGE_DRIVER: 'memory' })).toThrow(/STORAGE_DRIVER=memory is not allowed in production/);
    expect(() => loadConfig({ ...production, STORAGE_DRIVER: 'minio' })).not.toThrow();
  });

  it('rejects unknown driver names', () => {
    expect(() => loadConfig({ ...production, NODE_ENV: 'development', STORAGE_DRIVER: 's3' })).toThrow(/STORAGE_DRIVER/);
  });
});
