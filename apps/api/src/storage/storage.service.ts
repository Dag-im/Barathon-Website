import { Inject, Injectable, Logger } from '@nestjs/common';
import { AppConfig, APP_CONFIG } from '../config/config';
import { MinioStorageDriver } from './minio.driver';
import { MemoryStorageDriver } from './memory.driver';
import type { StorageDriver } from './storage.driver';

/** Facade over the configured object store. Tests swap the driver for an in-memory one. */
@Injectable()
export class StorageService {
  private readonly logger = new Logger('Storage');
  private driver: StorageDriver;
  /** False until the buckets exist (MinIO may not be ready yet). The memory driver needs none. */
  private bucketsReady: boolean;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {
    this.driver = config.env.STORAGE_DRIVER === 'memory' ? new MemoryStorageDriver() : new MinioStorageDriver(config);
    this.bucketsReady = config.env.STORAGE_DRIVER === 'memory';
    if (config.env.STORAGE_DRIVER === 'memory') this.logger.warn('STORAGE_DRIVER=memory: objects are kept in process memory and lost on restart');
  }

  setDriver(driver: StorageDriver): void {
    this.driver = driver;
    this.bucketsReady = true;
  }

  /**
   * Creates the buckets and the public-read policy (idempotent). Retries with a growing delay while MinIO
   * starts. Resolves false when every attempt failed; the readiness probe keeps trying one attempt at a time.
   */
  async ensureBucketsWithRetry(options: { attempts?: number; maxDelayMs?: number } = {}): Promise<boolean> {
    if (this.bucketsReady) return true;
    const attempts = options.attempts ?? Number.POSITIVE_INFINITY;
    const maxDelayMs = options.maxDelayMs ?? 10_000;
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      try {
        await this.driver.ensureBuckets();
        this.bucketsReady = true;
        this.logger.log(`buckets ready: ${this.bucketPublic}, ${this.bucketPrivate}`);
        return true;
      } catch (err) {
        this.logger.warn(`bucket setup attempt ${attempt} failed: ${(err as Error).message}`);
      }
      if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, Math.min(1000 * 2 ** (attempt - 1), maxDelayMs)));
    }
    return false;
  }

  get bucketPublic(): string {
    return this.config.env.MINIO_BUCKET_PUBLIC;
  }

  get bucketPrivate(): string {
    return this.config.env.MINIO_BUCKET_PRIVATE;
  }

  get raw(): StorageDriver {
    return this.driver;
  }

  /** Readiness: the object store answers and the buckets exist. A not-ready probe makes one bucket attempt. */
  async ping(): Promise<boolean> {
    if (!this.bucketsReady) {
      await this.ensureBucketsWithRetry({ attempts: 1 });
      if (!this.bucketsReady) return false;
    }
    return this.driver.ping().catch(() => false);
  }
}
