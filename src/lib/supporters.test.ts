import { describe, it, expect } from 'vitest';
import { cleanSupporters, safeUrl, linkLabel, SUPPORTERS } from './supporters';

describe('supporter wall', () => {
  it('keeps only http(s) links', () => {
    expect(safeUrl('https://soundcloud.com/x')).toBe('https://soundcloud.com/x');
    expect(safeUrl('http://mixcloud.com/x')).toBe('http://mixcloud.com/x');
    expect(safeUrl('javascript:alert(1)')).toBeUndefined();
    expect(safeUrl('data:text/html,hi')).toBeUndefined();
    expect(safeUrl('not a url')).toBeUndefined();
    expect(safeUrl(undefined)).toBeUndefined();
  });

  it('trims, caps, and de-duplicates names and drops blanks', () => {
    const out = cleanSupporters([
      { name: '  DJ   Nova ' },
      { name: 'dj nova', url: 'https://a.com' },
      { name: '   ' },
      { name: 'X'.repeat(80), url: 'javascript:void(0)' },
    ]);
    expect(out).toEqual([{ name: 'DJ Nova', url: undefined }, { name: 'X'.repeat(40), url: undefined }]);
  });

  it('labels links by host', () => {
    expect(linkLabel('https://www.soundcloud.com/dj')).toBe('soundcloud.com');
  });

  it('shipped list is valid', () => {
    expect(cleanSupporters(SUPPORTERS)).toHaveLength(SUPPORTERS.length);
  });
});
