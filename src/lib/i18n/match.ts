// Pure helpers for i18n (no browser APIs), so they can be unit-tested.

export type Vars = Record<string, string | number>;

const RTL_LANGUAGES = new Set(['ar', 'he', 'fa', 'ur']);

const base = (code: string) => code.toLowerCase().split(/[-_]/)[0];

export function isRtl(code: string): boolean {
  return RTL_LANGUAGES.has(base(code));
}

/** Replace `{name}` placeholders with values; unknown placeholders are left as-is. */
export function interpolate(template: string, vars?: Vars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (m, name) => (name in vars ? String(vars[name]) : m));
}

// Chinese is split by script, not just by country.
function chineseVariant(pref: string): string {
  const p = pref.toLowerCase();
  return /hant|-tw|-hk|-mo/.test(p) ? 'zh-TW' : 'zh-CN';
}

/**
 * Find the best supported locale for a list of user preferences
 * (e.g. navigator.languages). Tries an exact match first, then the same base
 * language (so `de-AT` → `de`, `pt-PT` → `pt-BR`). Returns null if nothing fits.
 */
export function matchLocale(prefs: readonly string[], supported: readonly string[]): string | null {
  const byLower = new Map(supported.map((s) => [s.toLowerCase(), s]));
  for (const raw of prefs) {
    if (!raw) continue;
    const pref = raw.replace('_', '-');
    const exact = byLower.get(pref.toLowerCase());
    if (exact) return exact;
    const b = base(pref);
    if (b === 'zh') {
      const zh = byLower.get(chineseVariant(pref).toLowerCase());
      if (zh) return zh;
    }
    const sameBase = supported.find((s) => base(s) === b);
    if (sameBase) return sameBase;
  }
  return null;
}
