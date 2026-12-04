// Genre knowledge used by the set builder and next-track picks.
//
// Everything here is a hard-coded local dictionary: no AI service, no network.
// Each entry has the words people use for the genre (in prompts and in
// Rekordbox Genre tags), a typical BPM range (used when a library has no
// genre tags), and a rough base energy from 0 (chill) to 1 (flat out).

export type GenreInfo = {
  id: string;
  label: string;
  aliases: string[];
  bpm: [number, number];
  energy: number;
};

export const GENRES: GenreInfo[] = [
  { id: 'deep-house', label: 'Deep House', aliases: ['deep house', 'deep-house', 'deephouse'], bpm: [115, 124], energy: 0.35 },
  { id: 'tech-house', label: 'Tech House', aliases: ['tech house', 'tech-house', 'techhouse'], bpm: [122, 128], energy: 0.6 },
  { id: 'progressive-house', label: 'Progressive House', aliases: ['progressive house', 'prog house'], bpm: [120, 128], energy: 0.55 },
  { id: 'melodic', label: 'Melodic House & Techno', aliases: ['melodic house & techno', 'melodic house and techno', 'melodic techno', 'melodic house', 'indie dance'], bpm: [118, 126], energy: 0.55 },
  { id: 'organic-house', label: 'Organic House', aliases: ['organic house', 'downtempo house'], bpm: [110, 122], energy: 0.3 },
  { id: 'afro-house', label: 'Afro House', aliases: ['afro house', 'afro-house', 'afrohouse', 'afro tech'], bpm: [118, 125], energy: 0.5 },
  { id: 'amapiano', label: 'Amapiano', aliases: ['amapiano'], bpm: [108, 116], energy: 0.45 },
  { id: 'disco', label: 'Disco / Nu Disco', aliases: ['nu disco', 'nu-disco', 'nudisco', 'disco', 'funk'], bpm: [110, 124], energy: 0.45 },
  { id: 'minimal', label: 'Minimal / Deep Tech', aliases: ['minimal / deep tech', 'minimal deep tech', 'deep tech', 'minimal', 'microhouse'], bpm: [122, 128], energy: 0.45 },
  { id: 'peak-techno', label: 'Peak Time Techno', aliases: ['peak time techno', 'peak-time techno', 'peaktime techno', 'peak time / driving', 'driving techno', 'big room techno'], bpm: [128, 140], energy: 0.85 },
  { id: 'hard-techno', label: 'Hard Techno', aliases: ['hard techno', 'industrial techno', 'hardgroove', 'schranz'], bpm: [140, 160], energy: 0.95 },
  { id: 'techno', label: 'Techno', aliases: ['techno'], bpm: [125, 140], energy: 0.7 },
  { id: 'trance', label: 'Trance', aliases: ['psytrance', 'psy trance', 'psy-trance', 'progressive trance', 'trance'], bpm: [128, 148], energy: 0.8 },
  { id: 'dnb', label: 'Drum & Bass', aliases: ['drum and bass', 'drum & bass', 'drum n bass', "drum 'n' bass", 'dnb', 'd&b', 'jungle', 'liquid'], bpm: [165, 178], energy: 0.8 },
  { id: 'dubstep', label: 'Dubstep / Bass', aliases: ['dubstep', 'riddim', 'bass music', 'bass house'], bpm: [126, 150], energy: 0.8 },
  { id: 'ukg', label: 'UK Garage', aliases: ['uk garage', 'ukg', 'speed garage', '2-step', '2 step', 'bassline', 'garage'], bpm: [128, 138], energy: 0.65 },
  { id: 'breaks', label: 'Breaks', aliases: ['breakbeat', 'breaks', 'electro'], bpm: [125, 135], energy: 0.65 },
  { id: 'edm', label: 'EDM / Big Room', aliases: ['big room', 'electro house', 'future house', 'mainstage', 'edm'], bpm: [124, 130], energy: 0.85 },
  { id: 'hardstyle', label: 'Hardstyle', aliases: ['hardstyle', 'hardcore', 'gabber'], bpm: [150, 180], energy: 0.95 },
  { id: 'house', label: 'House', aliases: ['house'], bpm: [118, 128], energy: 0.5 },
  { id: 'afrobeats', label: 'Afrobeats', aliases: ['afrobeats', 'afrobeat', 'afro beats', 'afropop', 'afro pop', 'afroswing'], bpm: [95, 115], energy: 0.55 },
  { id: 'dancehall', label: 'Dancehall / Reggaeton', aliases: ['dancehall', 'reggaeton', 'moombahton'], bpm: [88, 105], energy: 0.6 },
  { id: 'hip-hop', label: 'Hip-Hop', aliases: ['hip hop', 'hip-hop', 'hiphop', 'rap', 'trap'], bpm: [80, 100], energy: 0.5 },
  { id: 'rnb', label: 'R&B', aliases: ['r&b', 'rnb', 'r n b', 'soul'], bpm: [70, 105], energy: 0.4 },
  { id: 'downtempo', label: 'Downtempo / Chill', aliases: ['downtempo', 'chillout', 'chill out', 'ambient', 'lofi', 'lo-fi', 'balearic'], bpm: [80, 115], energy: 0.2 },
  { id: 'pop', label: 'Pop', aliases: ['top 40', 'top40', 'dance pop', 'pop', 'commercial'], bpm: [100, 130], energy: 0.55 },
];

const BY_ID = new Map(GENRES.map(g => [g.id, g]));
export const genreById = (id: string) => BY_ID.get(id);

// Longest aliases first, so "deep house" wins over "house".
const ALIASES: { alias: string; id: string; re: RegExp }[] = GENRES
  .flatMap(g => g.aliases.map(alias => ({ alias, id: g.id })))
  .sort((a, b) => b.alias.length - a.alias.length)
  .map(a => ({ ...a, re: new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(a.alias)}(?=$|[^\\p{L}\\p{N}])`, 'iu') }));

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Find the known genres mentioned in free text, longest match first.
 * Returns ids in order of appearance and the text with those words blanked out.
 */
export function findGenres(text: string): { ids: string[]; rest: string } {
  let rest = ` ${text.toLowerCase()} `;
  const found: { id: string; at: number }[] = [];
  for (const { id, re } of ALIASES) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(rest))) {
      const at = m.index + m[1].length;
      const len = m[0].length - m[1].length;
      if (!found.some(f => f.id === id)) found.push({ id, at });
      rest = rest.slice(0, at) + ' '.repeat(len) + rest.slice(at + len);
    }
  }
  found.sort((a, b) => a.at - b.at);
  return { ids: found.map(f => f.id), rest };
}

// Cache genre-tag lookups: a 50k library has only a few hundred distinct tags.
const tagCache = new Map<string, string[]>();

/** Which known genres a Rekordbox Genre tag belongs to ("Melodic House & Techno" -> ['melodic']). */
export function genresOfTag(tag: string | undefined): string[] {
  if (!tag) return [];
  const key = tag.toLowerCase();
  let hit = tagCache.get(key);
  if (!hit) {
    hit = findGenres(key).ids;
    tagCache.set(key, hit);
  }
  return hit;
}

/**
 * Does a track's Genre tag satisfy a requested genre?
 * "techno" accepts any techno sub-genre; "house" accepts deep/tech/afro house, etc.
 */
export function tagMatchesGenre(tag: string | undefined, wantedId: string): boolean {
  if (!tag) return false;
  const ids = genresOfTag(tag);
  if (ids.includes(wantedId)) return true;
  const wanted = BY_ID.get(wantedId);
  if (!wanted) return tag.toLowerCase().includes(wantedId); // library-only genre
  // Broad parents accept their sub-genres
  if (wantedId === 'techno') return ids.some(i => i === 'peak-techno' || i === 'hard-techno' || i === 'melodic' || i === 'minimal');
  if (wantedId === 'house') return ids.some(i => /house/.test(i) || i === 'melodic' || i === 'minimal');
  return false;
}

// Broad parent genres. When a library has (almost) no tracks tagged with a sub-genre,
// the set builder falls back to the parent before falling back to BPM alone:
// asking for "peak-time techno" in a library tagged plain "Techno" should still get techno.
const PARENT: Record<string, string> = {
  'peak-techno': 'techno',
  'hard-techno': 'techno',
  'minimal': 'techno',
  'deep-house': 'house',
  'tech-house': 'house',
  'progressive-house': 'house',
  'organic-house': 'house',
  'afro-house': 'house',
};

/** The broader genre a sub-genre belongs to ("peak-techno" -> "techno"), if any. */
export function parentGenre(id: string): string | undefined {
  return PARENT[id];
}
