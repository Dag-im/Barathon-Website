/** Inclusive byte range resolved against an object of `total` bytes. */
export interface ByteRange {
  start: number;
  end: number;
}

/**
 * Parses a single `bytes=` range (RFC 9110 14.1.2). Returns null when the header is absent or
 * not a single range (the whole object is then served), 'unsatisfiable' when the range lies outside
 * the object (416), and the resolved range otherwise.
 */
export function parseRange(header: string | undefined, total: number): ByteRange | 'unsatisfiable' | null {
  const m = header?.trim().match(/^bytes=(\d*)-(\d*)$/);
  if (!m || (m[1] === '' && m[2] === '')) return null;
  if (total <= 0) return 'unsatisfiable';
  if (m[1] === '') {
    const suffix = Number(m[2]);
    if (suffix === 0) return 'unsatisfiable';
    return { start: Math.max(0, total - suffix), end: total - 1 };
  }
  const start = Number(m[1]);
  if (start >= total) return 'unsatisfiable';
  const end = m[2] === '' ? total - 1 : Math.min(Number(m[2]), total - 1);
  if (end < start) return 'unsatisfiable';
  return { start, end };
}
