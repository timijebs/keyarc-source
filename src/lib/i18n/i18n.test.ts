import { describe, expect, it } from 'vitest';
import { interpolate, isRtl, matchLocale } from './match';

type Dict = Record<string, string>;
const all = import.meta.glob<Dict>('./locales/*.json', { eager: true, import: 'default' });
const en = all['./locales/en.json'];
const files = Object.keys(all).filter((f) => !f.endsWith('/en.json'));
const load = (f: string) => all[f];

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');
const boldCount = (s: string) => (s.match(/<b>/g) ?? []).length;

describe('locale files', () => {
  it('ships a broad set of languages', () => {
    expect(files.length).toBeGreaterThanOrEqual(15);
  });

  for (const file of files) {
    describe(file, () => {
      const dict = load(file);
      it('has exactly the same keys as English', () => {
        expect(Object.keys(dict).sort()).toEqual(Object.keys(en).sort());
      });
      it('keeps every {placeholder} and <b> tag', () => {
        for (const key of Object.keys(en)) {
          expect(placeholders(dict[key] ?? ''), `${file} ${key}`).toBe(placeholders(en[key]));
          expect(boldCount(dict[key] ?? ''), `${file} ${key}`).toBe(boldCount(en[key]));
        }
      });
      it('has no empty strings', () => {
        for (const [key, v] of Object.entries(dict)) expect(v.trim(), `${file} ${key}`).not.toBe('');
      });
    });
  }
});

describe('matchLocale', () => {
  const supported = ['en', 'de', 'pt-BR', 'zh-CN', 'zh-TW', 'ar'];
  it('matches exact codes case-insensitively', () => {
    expect(matchLocale(['PT-br'], supported)).toBe('pt-BR');
  });
  it('falls back to the base language', () => {
    expect(matchLocale(['de-AT'], supported)).toBe('de');
    expect(matchLocale(['pt-PT'], supported)).toBe('pt-BR');
  });
  it('picks the right Chinese script', () => {
    expect(matchLocale(['zh-HK'], supported)).toBe('zh-TW');
    expect(matchLocale(['zh-Hant'], supported)).toBe('zh-TW');
    expect(matchLocale(['zh'], supported)).toBe('zh-CN');
    expect(matchLocale(['zh-SG'], supported)).toBe('zh-CN');
  });
  it('walks the preference list in order and returns null when nothing fits', () => {
    expect(matchLocale(['xx', 'fr', 'de'], supported)).toBe('de');
    expect(matchLocale(['xx'], supported)).toBeNull();
  });
});

describe('helpers', () => {
  it('interpolates placeholders', () => {
    expect(interpolate('Tracks: {count}', { count: 3 })).toBe('Tracks: 3');
    expect(interpolate('{a} {b}', { a: 1 })).toBe('1 {b}');
  });
  it('detects right-to-left languages', () => {
    expect(isRtl('ar')).toBe(true);
    expect(isRtl('he-IL')).toBe(true);
    expect(isRtl('en')).toBe(false);
  });
});
