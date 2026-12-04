import { describe, it, expect } from 'vitest';
import { normalizeKey, classicalToCamelot } from './keyNormalization';

describe('normalizeKey', () => {
  it('returns null for empty input', () => {
    expect(normalizeKey(undefined)).toBeNull();
    expect(normalizeKey(null)).toBeNull();
    expect(normalizeKey('')).toBeNull();
  });

  it('passes Camelot keys through, upper-cased and trimmed', () => {
    expect(normalizeKey('8A')).toBe('8A');
    expect(normalizeKey('12b')).toBe('12B');
    expect(normalizeKey('  1A ')).toBe('1A');
  });

  it('rejects out-of-range Camelot-looking values', () => {
    expect(normalizeKey('13A')).toBeNull();
    expect(normalizeKey('0B')).toBeNull();
  });

  it('maps Rekordbox classical notation', () => {
    expect(normalizeKey('Am')).toBe('8A');
    expect(normalizeKey('C')).toBe('8B');
    expect(normalizeKey('F#m')).toBe('11A');
    expect(normalizeKey('Bbm')).toBe('3A');
    expect(normalizeKey('Db')).toBe('3B');
  });

  it('maps long-form names and enharmonic spellings to the same key', () => {
    expect(normalizeKey('A minor')).toBe('8A');
    expect(normalizeKey('G# minor')).toBe(normalizeKey('Ab minor'));
    expect(normalizeKey('Gb major')).toBe('2B');
  });

  it('returns null for unknown values', () => {
    expect(normalizeKey('H#')).toBeNull();
    expect(normalizeKey('unknown')).toBeNull();
  });

  it('only maps to valid Camelot keys and covers all 24', () => {
    const values = new Set(Object.values(classicalToCamelot));
    expect(values.size).toBe(24);
    for (const v of values) expect(v).toMatch(/^([1-9]|1[0-2])[AB]$/);
  });
});
