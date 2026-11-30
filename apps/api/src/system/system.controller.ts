import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Inject } from '@nestjs/common';
import { AppConfig, APP_CONFIG } from '../config/config';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { SchedulerService } from '../jobs/scheduler.service';

const STARTED_AT = new Date();

/** Operational snapshot for the admin System screen (no secrets, no connection strings). */
@ApiTags('admin-system')
@Controller('admin/system')
export class SystemController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly scheduler: SchedulerService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Get()
  async info() {
    const env = this.config.env;
    const dbStarted = Date.now();
    let database: { ok: boolean; latencyMs: number; migrationsApplied: number; lastMigrationAt: string | null };
    try {
      await this.prisma.client.$queryRaw`SELECT 1`;
      const [migrations] = await this.prisma.client.$queryRaw<Array<{ applied: bigint; last: Date | null }>>`
        SELECT COUNT(*)::bigint AS applied, MAX(finished_at) AS last FROM _prisma_migrations WHERE rolled_back_at IS NULL`;
      database = { ok: true, latencyMs: Date.now() - dbStarted, migrationsApplied: Number(migrations.applied), lastMigrationAt: migrations.last?.toISOString() ?? null };
    } catch {
      database = { ok: false, latencyMs: Date.now() - dbStarted, migrationsApplied: 0, lastMigrationAt: null };
    }
    const storageOk = await this.storage.ping();
    const runs = this.scheduler.lastRuns;
    return {
      app: {
        name: 'barathon-api',
        version: '0.1.0',
        environment: env.NODE_ENV,
        nodeVersion: process.version,
        startedAt: STARTED_AT.toISOString(),
        uptimeSeconds: Math.round(process.uptime()),
        memoryRssMb: Math.round(process.memoryUsage().rss / 1048576),
      },
      database,
      storage: {
        driver: env.STORAGE_DRIVER,
        ok: storageOk,
        publicBucket: env.MINIO_BUCKET_PUBLIC,
        privateBucket: env.MINIO_BUCKET_PRIVATE,
      },
      jobs: {
        lastPublishRunAt: runs.publish?.toISOString() ?? null,
        lastTrashPurgeAt: runs.purge?.toISOString() ?? null,
        lastMessagePurgeAt: runs.messagePurge?.toISOString() ?? null,
      },
      retention: {
        trashDays: env.TRASH_RETENTION_DAYS,
        auditDays: env.AUDIT_RETENTION_DAYS,
        messageDays: env.MESSAGE_RETENTION_DAYS,
      },
      limits: {
        maxImageUploadMb: env.MAX_IMAGE_UPLOAD_MB,
        maxVideoUploadMb: env.MAX_VIDEO_UPLOAD_MB,
        maxDocumentUploadMb: env.MAX_DOCUMENT_UPLOAD_MB,
      },
      features: {
        videoPosters: Boolean(env.FFMPEG_PATH),
        revalidation: Boolean(env.WEB_REVALIDATE_URL),
        rateLimits: env.RATE_LIMITS_ENABLED,
        swagger: env.SWAGGER_ENABLED,
      },
    };
  }
}
