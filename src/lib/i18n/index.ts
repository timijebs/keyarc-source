// KeyArc i18n: a tiny, dependency-free translation layer built on Svelte stores.
//
// Adding a language = dropping one JSON file into ./locales/ named after its
// BCP 47 code (e.g. `sv.json`, `pt-BR.json`). It is picked up automatically,
// shows up in the language menu under its native name, and is lazy-loaded only
// when selected. Missing keys fall back to English. Right-to-left languages
// (Arabic, Hebrew, Persian, Urdu) flip the page direction automatically.
//
// Everything runs in the browser: the user's choice is kept in localStorage only.

import { derived, get, writable } from 'svelte/store';
import en from './locales/en.json';
import { interpolate, matchLocale, isRtl, type Vars } from './match';

export type Dict = Record<string, string>;
export type Translate = (key: string, vars?: Vars) => string;

const STORAGE_KEY = 'keyarc.locale';
export const DEFAULT_LOCALE = 'en';

const english = en as Dict;

// Every locale file except English is a separate lazy chunk.
const loaders = import.meta.glob<Dict>(['./locales/*.json', '!./locales/en.json'], { import: 'default' });

const codeFromPath = (p: string) => p.slice(p.lastIndexOf('/') + 1, -'.json'.length);
const loaderByCode = new Map(Object.entries(loaders).map(([p, load]) => [codeFromPath(p), load]));

/** All supported locale codes, English first. */
export const LOCALES: string[] = [DEFAULT_LOCALE, ...[...loaderByCode.keys()].sort()];

/** Native display name for a locale code, e.g. "Deutsch", "日本語". */
export function nativeName(code: string): string {
  try {
    const name = new Intl.DisplayNames([code], { type: 'language' }).of(code);
    if (name) return name.charAt(0).toLocaleUpperCase(code) + name.slice(1);
  } catch { /* old browser: fall through */ }
  return code;
}

export const locale = writable<string>(DEFAULT_LOCALE);
const dictionary = writable<Dict>(english);

export const dir = derived(locale, ($l) => (isRtl($l) ? 'rtl' : 'ltr'));

export const t = derived(dictionary, ($d): Translate => (key, vars) =>
  interpolate($d[key] ?? english[key] ?? key, vars));

const cache = new Map<string, Dict>([[DEFAULT_LOCALE, english]]);

async function loadDict(code: string): Promise<Dict> {
  const hit = cache.get(code);
  if (hit) return hit;
  const load = loaderByCode.get(code);
  if (!load) return english;
  const d = await load();
  cache.set(code, d);
  return d;
}

function applyToDocument(code: string) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = code;
  document.documentElement.dir = isRtl(code) ? 'rtl' : 'ltr';
}

/** Switch language and remember the choice in this browser. */
export async function setLocale(code: string, persist = true): Promise<void> {
  const target = LOCALES.includes(code) ? code : DEFAULT_LOCALE;
  try {
    const d = await loadDict(target);
    dictionary.set(d);
    locale.set(target);
  } catch {
    dictionary.set(english);
    locale.set(DEFAULT_LOCALE);
  }
  applyToDocument(get(locale));
  if (persist) {
    try { localStorage.setItem(STORAGE_KEY, get(locale)); } catch { /* storage blocked */ }
  }
}

/** Pick the saved language, else the browser's, else English. Call before mounting the app. */
export async function initI18n(): Promise<void> {
  let saved: string | null = null;
  try { saved = localStorage.getItem(STORAGE_KEY); } catch { /* storage blocked */ }
  const prefs = [
    ...(saved ? [saved] : []),
    ...(typeof navigator !== 'undefined' ? (navigator.languages ?? [navigator.language]) : []),
  ];
  await setLocale(matchLocale(prefs, LOCALES) ?? DEFAULT_LOCALE, false);
}
