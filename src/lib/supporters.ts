// KeyArc Supporter Wall.
//
// There is no backend, so the wall is a plain list that ships with the app.
// When someone tips on Buy Me a Coffee (https://buymeacoffee.com/keyarc) and
// leaves their DJ name and a link in the message, add them to SUPPORTERS below
// and redeploy. Newest first. Only add people who actually tipped and asked to
// be listed: never invent names.
//
//   { name: 'DJ Example', url: 'https://soundcloud.com/dj-example' },

export type Supporter = {
  /** DJ / artist name as the supporter wants it shown. */
  name: string;
  /** Optional profile link (SoundCloud, Mixcloud, Instagram, ...). https only. */
  url?: string;
};

export const SUPPORTERS: Supporter[] = [];

/** KeyArc's Buy Me a Coffee page. */
export const SUPPORT_URL = 'https://buymeacoffee.com/keyarc';

const MAX_NAME = 40;

/**
 * Clean a raw list before it reaches the page: trims and caps names, drops
 * empty or duplicate entries, and keeps only http(s) links so a typo or a
 * pasted `javascript:` URL can never become a clickable script.
 */
export function cleanSupporters(list: readonly Supporter[]): Supporter[] {
  const seen = new Set<string>();
  const out: Supporter[] = [];
  for (const s of list) {
    const name = (s?.name ?? '').trim().replace(/\s+/g, ' ').slice(0, MAX_NAME);
    if (!name) continue;
    const id = name.toLocaleLowerCase();
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ name, url: safeUrl(s.url) });
  }
  return out;
}

export function safeUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : undefined;
  } catch {
    return undefined;
  }
}

/** Short label for a supporter link, e.g. "soundcloud.com". */
export function linkLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
