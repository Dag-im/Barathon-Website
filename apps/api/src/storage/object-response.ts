import type { Response } from 'express';
import type { StorageDriver } from './storage.driver';
import { parseRange } from './range';

export interface ObjectResponseOptions {
  bucket: string;
  key: string;
  /** Used when the object has no stored content type. */
  fallbackContentType: string;
  /** Cache-Control value for successful responses. */
  cacheControl: string;
  /** `inline` or `attachment; filename=...`. */
  disposition?: string;
  range?: string | undefined;
}

/**
 * Streams an object with byte-range support. Returns false (and writes nothing) when the object
 * does not exist, so the caller can answer 404 in the standard error envelope.
 */
export async function sendObject(storage: StorageDriver, res: Response, opts: ObjectResponseOptions): Promise<boolean> {
  const stat = await storage.stat(opts.bucket, opts.key);
  if (!stat) return false;
  const total = stat.size;
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', stat.contentType ?? opts.fallbackContentType);
  res.setHeader('Cache-Control', opts.cacheControl);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (opts.disposition) res.setHeader('Content-Disposition', opts.disposition);
  const range = parseRange(opts.range, total);
  if (range === 'unsatisfiable') {
    res.setHeader('Content-Range', `bytes */${total}`);
    res.status(416).end();
    return true;
  }
  const { start, end } = range ?? { start: 0, end: total - 1 };
  if (range) {
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
  }
  res.setHeader('Content-Length', String(end - start + 1));
  if (total === 0) {
    res.end();
    return true;
  }
  const stream = await storage.read(opts.bucket, opts.key, start, end);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
  return true;
}
