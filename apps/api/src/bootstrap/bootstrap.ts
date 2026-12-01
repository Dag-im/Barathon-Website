import { spawnSync } from 'child_process';
import { randomInt } from 'crypto';
import { dirname, join, resolve } from 'path';
import { AppConfig } from '../config/config';
import { PrismaService } from '../prisma/prisma.service';
import { PasswordService } from '../auth/password.service';
import { AuditService } from '../audit/audit.service';
import { SettingsService } from '../settings/settings.service';
import { NavigationService } from '../navigation/navigation.service';
import { StorageService } from '../storage/storage.service';
import { seedAll, newSeedReport } from '../seed/seed';
import { ensureLegalPages, restoreLeaderPrimary } from '../seed/leader-and-legal';

const SCHEMA_PATH = resolve(__dirname, '..', '..', 'prisma', 'schema.prisma');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface BootstrapDeps {
  prisma: PrismaService;
  passwords: PasswordService;
  audit: AuditService;
  settings: SettingsService;
  nav: NavigationService;
  storage: StorageService;
  config: AppConfig;
  log: (line: string) => void;
}

export interface BootstrapSummary {
  migrations: 'applied' | 'skipped';
  storage: 'ready' | 'pending' | 'not-used';
  seeded: boolean;
  admin: 'created' | 'exists' | 'not-configured';
}

/** `prisma migrate deploy` through the Prisma CLI shipped with the API (the same command the Docker entrypoint runs). */
export function runMigrations(): void {
  const cli = join(dirname(require.resolve('prisma/package.json')), 'build', 'index.js');
  const result = spawnSync(process.execPath, [cli, 'migrate', 'deploy', '--schema', SCHEMA_PATH], { stdio: 'inherit', env: process.env });
  if (result.status !== 0) throw new Error('prisma migrate deploy failed; the database is not migrated');
}

const pick = (chars: string) => chars[randomInt(chars.length)];

/** A random password of `length` characters with every character class. Lookalike characters are left out. */
export function generatePassword(length = 24): string {
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const symbols = '!@#$%^&*-_=+?';
  const all = `${lower}${upper}${digits}${symbols}`;
  const chars = [pick(lower), pick(upper), pick(digits), pick(symbols)];
  while (chars.length < length) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

/**
 * Idempotent start-up work, safe to run on every container start: migrations, MinIO buckets, the seed when the
 * database is empty, the primary leader message and legal pages, then the first administrator when none exists.
 * An existing administrator is never changed.
 */
export async function runBootstrap(deps: BootstrapDeps, options: { migrate: boolean }): Promise<BootstrapSummary> {
  const { prisma, passwords, audit, settings, nav, storage, config, log } = deps;
  const db = prisma.client;

  if (options.migrate) runMigrations();
  log(`migrations: ${options.migrate ? 'applied' : 'skipped'}`);

  let storageState: BootstrapSummary['storage'] = 'not-used';
  if (config.env.STORAGE_DRIVER === 'minio') {
    const ready = await storage.ensureBucketsWithRetry({ attempts: 30, maxDelayMs: 5_000 });
    storageState = ready ? 'ready' : 'pending';
    log(ready ? 'storage: buckets ready' : 'storage: MinIO is not reachable yet; the API keeps retrying and /health/ready stays 503 until it is');
  }

  const counts = await Promise.all([db.page.count(), db.product.count(), db.brand.count(), db.service.count(), db.post.count()]);
  const empty = counts.every((n: number) => n === 0);
  if (empty) {
    await seedAll(prisma, settings, nav, passwords, audit, { demoContent: config.env.SEED_DEMO_CONTENT, report: newSeedReport() });
    log('seed: content imported into the empty database');
  }
  if (config.env.SEED_DEMO_CONTENT) await ensureLegalPages(prisma, nav, true);
  if (await restoreLeaderPrimary(prisma)) log('seed: primary leader message restored');

  let admin: BootstrapSummary['admin'] = 'exists';
  if ((await db.user.count()) === 0) {
    const email = config.env.ADMIN_EMAIL.trim().toLowerCase();
    if (!email || !EMAIL.test(email)) {
      admin = 'not-configured';
      log('admin: no administrator exists and ADMIN_EMAIL is not a valid address; run admin:create to add one');
    } else {
      const generated = config.env.ADMIN_PASSWORD === '';
      const password = generated ? generateUntilPolicy(passwords, email) : config.env.ADMIN_PASSWORD;
      if (password === config.env.ADMIN_RESET_PASSWORD) throw new Error('ADMIN_PASSWORD must differ from ADMIN_RESET_PASSWORD');
      if (!generated) passwords.assertPolicy(password, email.split('@')[0]);
      const user = await db.user.create({
        data: { email, name: 'Administrator', passwordHash: await passwords.hash(password), mustChangePassword: generated },
      });
      await audit.record({ action: 'CREATE', summary: `Administrator ${email} created by bootstrap`, entityType: 'User', entityId: user.id, actorEmail: 'CLI' });
      admin = 'created';
      if (generated) {
        log(['', '============================================================', `Administrator account created: ${email}`, `Generated password (shown ONCE, change it at first sign-in): ${password}`, '============================================================', ''].join('\n'));
      } else {
        log(`admin: created ${email} from ADMIN_PASSWORD`);
      }
    }
  } else {
    log('admin: an administrator already exists; nothing changed');
  }

  return { migrations: options.migrate ? 'applied' : 'skipped', storage: storageState, seeded: empty, admin };
}

/** A generated password that also passes the password policy (it almost always does on the first try). */
function generateUntilPolicy(passwords: PasswordService, email: string): string {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = generatePassword();
    try {
      passwords.assertPolicy(candidate, email.split('@')[0]);
      return candidate;
    } catch {
      continue;
    }
  }
  throw new Error('could not generate a password that passes the policy');
}
