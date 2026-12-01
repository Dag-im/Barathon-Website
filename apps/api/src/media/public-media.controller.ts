import { Controller, Get, Headers, Req, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Public } from '../common/decorators/access.decorators';
import { ApiError } from '../common/utils/errors';
import { sendObject } from '../storage/object-response';
import { StorageService } from '../storage/storage.service';

/** Object keys under media/ are versioned (media/{yyyy}/{mm}/{id}/v{n}/...), so they never change. */
const CACHE_IMMUTABLE = 'public, max-age=31536000, immutable';
const KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*(\/[A-Za-z0-9][A-Za-z0-9._-]*)*$/;

const CONTENT_TYPES: Record<string, string> = {
  webp: 'image/webp',
  avif: 'image/avif',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
  mp4: 'video/mp4',
  webm: 'video/webm',
};

/**
 * Public media under `/media/*`, served from the public bucket (`media/...`). The production
 * reverse proxy normally maps `/media/*` straight to MinIO (see README, "Reverse proxy"). This route
 * is the same contract served by the API, for deployments without that rule and for local runs
 * with STORAGE_DRIVER=memory. It is excluded from the `/api/v1` global prefix.
 */
@ApiExcludeController()
@Controller()
export class PublicMediaController {
  constructor(private readonly storage: StorageService) {}

  @Public()
  @Get('media/*path')
  async serve(@Req() req: Request, @Headers('range') range: string | undefined, @Res() res: Response): Promise<void> {
    const rel = req.path.replace(/^\/media\//, '');
    if (!KEY_PATTERN.test(rel) || rel.split('/').includes('..') || rel.length > 512) throw ApiError.notFound('Media');
    const ext = rel.split('.').pop()?.toLowerCase() ?? '';
    const sent = await sendObject(this.storage.raw, res, {
      bucket: this.storage.bucketPublic,
      key: `media/${rel}`,
      fallbackContentType: CONTENT_TYPES[ext] ?? 'application/octet-stream',
      cacheControl: CACHE_IMMUTABLE,
      disposition: 'inline',
      range,
    });
    if (!sent) throw ApiError.notFound('Media');
  }
}
