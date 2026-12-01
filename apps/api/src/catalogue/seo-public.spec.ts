import { descriptionFromCandidates, fitDescription, metaDescriptionFrom, plainTextOf, META_DESCRIPTION_MAX } from './seo-public';
import { ABOUT_META_DESCRIPTION } from '../seed/seed';

describe('page-specific meta descriptions (F4)', () => {
  it('strips markup and decodes the common entities', () => {
    expect(plainTextOf('<p>Tom &amp; Jerry&nbsp;<b>live</b></p>')).toBe('Tom & Jerry live');
  });

  it('takes the first sentence of the body', () => {
    const body = '<p>Since our founding in 2007, we supply rock drilling equipment across Ethiopia.</p><p>Second paragraph.</p>';
    expect(metaDescriptionFrom(body)).toBe('Since our founding in 2007, we supply rock drilling equipment across Ethiopia.');
  });

  it('never returns more than 155 characters, and ends on a word boundary with an ellipsis', () => {
    const long = `${'word '.repeat(80)}end.`;
    const described = metaDescriptionFrom(long) as string;
    expect(described.length).toBeLessThanOrEqual(META_DESCRIPTION_MAX);
    expect(described.endsWith('…')).toBe(true);
    expect(described).not.toMatch(/\s…$/);
  });

  it('keeps a text that already fits, without an ellipsis', () => {
    expect(fitDescription('Short text.')).toBe('Short text.');
  });

  it('extends a very short first sentence with the next one', () => {
    expect(metaDescriptionFrom('Hi there. We sell drilling tools and compressed air systems for mines and quarries.')).toBe(
      'Hi there. We sell drilling tools and compressed air systems for mines and quarries.',
    );
  });

  it('returns null for empty input and picks the first usable candidate', () => {
    expect(metaDescriptionFrom('<p>  </p>')).toBeNull();
    expect(descriptionFromCandidates(null, '', 'Fallback sentence here.')).toBe('Fallback sentence here.');
    expect(descriptionFromCandidates(null, undefined)).toBeNull();
  });

  it('the seeded About description is page-specific and within the limit', () => {
    expect(ABOUT_META_DESCRIPTION.length).toBeLessThanOrEqual(META_DESCRIPTION_MAX);
    expect(ABOUT_META_DESCRIPTION).toContain('Baraton Group Co.');
  });
});
