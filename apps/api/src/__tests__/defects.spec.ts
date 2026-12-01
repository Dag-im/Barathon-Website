import { z } from 'zod';
import { cacheControlFor, PUBLIC_CACHE_CONTROL } from '../common/http/configure-http';
import { issueField, issueMessage, parse } from '../common/content/crud.controller';
import { ApiError } from '../common/utils/errors';
import { slugInput } from '../common/utils/slug';
import { scoreSpam } from '../contact/contact.service';

describe('cache headers by path', () => {
  it('public GET is cacheable except preview', () => {
    expect(cacheControlFor('GET', '/api/v1/public/products')).toBe(PUBLIC_CACHE_CONTROL);
    expect(cacheControlFor('GET', '/api/v1/public/preview/product/abc')).toBeNull();
  });

  it('admin and auth are never stored, public POST (contact) gets no shared-cache header', () => {
    expect(cacheControlFor('GET', '/api/v1/admin/dashboard')).toBe('no-store');
    expect(cacheControlFor('POST', '/api/v1/admin/products')).toBe('no-store');
    expect(cacheControlFor('GET', '/api/v1/auth/me')).toBe('no-store');
    expect(cacheControlFor('POST', '/api/v1/public/contact')).toBeNull();
  });

  it('the public value is exactly the one the web relies on', () => {
    expect(PUBLIC_CACHE_CONTROL).toBe('public, s-maxage=60, stale-while-revalidate=300');
  });
});

describe('validation messages', () => {
  const schema = z.object({ title: z.string(), kind: z.enum(['LLC', 'PLC']) }).strict();

  it('names required fields, enum choices and unknown keys', () => {
    const r = schema.safeParse({ kind: 'GMBH', extra: 1 });
    expect(r.success).toBe(false);
    if (r.success) return;
    const messages = r.error.issues.map((i) => {
      const field = issueField(i);
      return { field, message: issueMessage(i, field) };
    });
    expect(messages).toEqual(
      expect.arrayContaining([
        { field: 'title', message: 'title is required' },
        { field: 'kind', message: 'kind must be one of LLC, PLC' },
        { field: 'extra', message: 'extra is not an editable field' },
      ]),
    );
  });

  it('parse() throws a 422 VALIDATION_FAILED with details', () => {
    try {
      parse(schema, { title: 'x', kind: 'LLC', nope: true });
      throw new Error('expected a validation error');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).getStatus()).toBe(422);
      expect((err as ApiError).details).toEqual([expect.objectContaining({ field: 'nope' })]);
    }
  });
});

describe('optional slug input', () => {
  it('accepts omitted, null and strings (empty means generate)', () => {
    expect(slugInput.safeParse(undefined).success).toBe(true);
    expect(slugInput.safeParse(null).success).toBe(true);
    expect(slugInput.safeParse('').success).toBe(true);
    expect(slugInput.safeParse('rock-drills').success).toBe(true);
    expect(slugInput.safeParse(42).success).toBe(false);
  });
});

describe('spam scoring', () => {
  const base = { email: 'buyer@company.et', name: 'Abebe', ipDuplicate: false, emailBlocked: false };

  it('three links and two spam phrases reach the SPAM threshold of 5', () => {
    const spam = scoreSpam({ ...base, message: 'crypto profit and casino at http://a.example http://b.example http://c.example' });
    expect(spam.score).toBeGreaterThanOrEqual(5);
    expect(spam.reasons).toEqual(expect.arrayContaining(['many-links', 'spam-phrase']));
  });

  it('a normal enquiry scores below the threshold', () => {
    const ham = scoreSpam({ ...base, message: 'We would like a quote for two rock drills.' });
    expect(ham.score).toBeLessThan(5);
    expect(ham.reasons).toEqual([]);
  });
});
