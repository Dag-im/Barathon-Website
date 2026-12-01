import { cleanTestData, TEST_PREFIXES } from './clean-test-data';
import { PrismaService } from '../prisma/prisma.service';

describe('db:clean-test-data guard rails (F11)', () => {
  it('only the E2E, QA, e2e- and qa- prefixes are matched', () => {
    expect([...TEST_PREFIXES]).toEqual(['E2E', 'QA', 'e2e-', 'qa-']);
  });

  it('refuses to run in production before it touches the database', async () => {
    const untouched = { client: new Proxy({}, { get: () => { throw new Error('database must not be reached'); } }) } as unknown as PrismaService;
    await expect(cleanTestData(untouched, { dryRun: true, nodeEnv: 'production' })).rejects.toThrow(/refuses to run when NODE_ENV=production/);
  });
});
