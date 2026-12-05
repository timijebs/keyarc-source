// Example prompts made from the tracks the user has selected, so the ideas under the
// prompt box fit their own music instead of being generic ("tech house 124-128 bpm" only
// shows up when the playlist actually has tech house around 124-128 BPM).
//
// Rule-based and local like the rest of the set builder: count the Genre tags, find where
// the BPMs bunch up, and only suggest what those tracks can carry. Ideas leave the length
// out: that's the DJ's slot, which KeyArc can't guess, so a set runs up to the default hour
// unless the DJ types one. Every idea is run back through parsePrompt() and dropped if
// KeyArc wouldn't read it the way it was meant.
// Prompts stay in English because the prompt reader understands English DJ terms best.

import type { Track } from './types';
import { genreById, genresOfTag } from './genres';
import { DEFAULT_SET_MINUTES, densestWindow, parsePrompt, playedSeconds } from './setBuilder';

// How each dictionary genre is written in a suggestion: short, and an alias genres.ts knows.
const SPOKEN: Record<string, string> = {
  'deep-house': 'deep house',
  'tech-house': 'tech house',
  'progressive-house': 'progressive house',
  'melodic': 'melodic techno',
  'organic-house': 'organic house',
  'afro-house': 'afro house',
  'amapiano': 'amapiano',
  'disco': 'nu disco',
  'minimal': 'minimal',
  'peak-techno': 'peak-time techno',
  'hard-techno': 'hard techno',
  'techno': 'techno',
  'trance': 'trance',
  'dnb': 'drum & bass',
  'dubstep': 'dubstep',
  'ukg': 'uk garage',
  'breaks': 'breaks',
  'edm': 'big room',
  'hardstyle': 'hardstyle',
  'house': 'house',
  'afrobeats': 'afrobeats',
  'dancehall': 'dancehall',
  'hip-hop': 'hip-hop',
  'rnb': 'r&b',
  'downtempo': 'downtempo',
  'pop': 'pop',
};

type GenreStat = { id: string; spoken: string; count: number; bpms: number[]; median: number; energy: number; tracks: Track[] };

const median = (sorted: number[]) => sorted[Math.floor(sorted.length / 2)];

/** Two genres only make a "warm-up into" idea if their median BPMs are this close (share of the lower one). */
const PAIR_BPM_GAP = 0.15;

/** Least music (played minutes) an idea needs before it's worth suggesting. */
const MIN_IDEA_MINUTES = 20;

function bpmWindow(sortedBpms: number[], width = 4): [number, number] {
  const [lo, hi] = densestWindow(sortedBpms, width);
  return [Math.round(lo), Math.round(hi)];
}

/** Library tags the dictionary doesn't know ("Gqom"), usable as-is if they're plain words. */
function plainTag(tag: string): string | null {
  const t = tag.trim().toLowerCase();
  if (t.length < 3 || t.length > 24) return null;
  if (!/^[\p{L}][\p{L}\p{N} '&-]*$/u.test(t)) return null;
  if (/\b(to|into|then|before|and|bpm|min|hour)\b/.test(t)) return null;
  return t;
}

const minutesOf = (tracks: Track[]) => tracks.reduce((s, t) => s + playedSeconds(t), 0) / 60;
/** Can these tracks fill `min` minutes of a set (with some slack)? */
const fills = (tracks: Track[], min: number) => minutesOf(tracks) * 0.85 >= min;

function genreStats(tracks: Track[]): GenreStat[] {
  const by = new Map<string, { spoken: string; bpms: number[]; energy: number; tracks: Track[] }>();
  for (const t of tracks) {
    if (!t.genre || !(t.bpm > 0)) continue;
    const ids = genresOfTag(t.genre);
    if (ids.length) {
      const id = ids[0];
      const info = genreById(id);
      if (!info || !SPOKEN[id]) continue;
      let s = by.get(id);
      if (!s) by.set(id, (s = { spoken: SPOKEN[id], bpms: [], energy: info.energy, tracks: [] }));
      s.bpms.push(t.bpm);
      s.tracks.push(t);
    } else {
      const tag = plainTag(t.genre);
      if (!tag) continue;
      let s = by.get(tag);
      if (!s) by.set(tag, (s = { spoken: tag, bpms: [], energy: 0.5, tracks: [] }));
      s.bpms.push(t.bpm);
      s.tracks.push(t);
    }
  }
  return [...by.entries()]
    .map(([id, s]) => {
      const bpms = s.bpms.sort((a, b) => a - b);
      return { id, spoken: s.spoken, count: bpms.length, bpms, median: median(bpms), energy: s.energy, tracks: s.tracks };
    })
    .sort((a, b) => b.count - a.count);
}

/** Does KeyArc read the prompt the way it was written? (same genres, phase by phase) */
function readsAs(prompt: string, libraryTags: string[], genresPerPhase: string[][]): boolean {
  const plan = parsePrompt(prompt, libraryTags);
  if (plan.understood === false) return false;
  if (plan.phases.length !== genresPerPhase.length) return false;
  return plan.phases.every((p, i) => {
    const want = genresPerPhase[i];
    return p.genres.length === want.length && want.every(g => p.genres.includes(g));
  });
}

/**
 * Up to `max` example prompts that fit these tracks.
 * @param tracks the tracks the set would be built from (the selected playlists, or the library)
 * @param libraryTags distinct Genre tags in the whole library (what parsePrompt is given)
 */
export function suggestPrompts(tracks: Track[], libraryTags: string[], max = 3): string[] {
  const usable = tracks.filter(t => t.bpm > 0 && t.camelotKey);
  if (usable.length < 4) return [];

  if (!fills(usable, MIN_IDEA_MINUTES)) return [];

  // Genres with enough tracks to carry part of a set
  const minCount = Math.max(3, Math.round(usable.length * 0.08));
  const genres = genreStats(usable).filter(g => g.count >= minCount).slice(0, 4);

  const out: string[] = [];
  const add = (prompt: string, phases: string[][]) => {
    if (out.length >= max || out.includes(prompt)) return;
    if (readsAs(prompt, libraryTags, phases)) out.push(prompt);
  };

  const allBpms = usable.map(t => t.bpm).sort((a, b) => a - b);

  if (genres.length > 0) {
    // 1. The main genre, where its BPMs bunch up. The range is only added when that window
    //    alone can fill the default set; otherwise the builder picks the BPMs.
    const top = genres[0];
    const [lo, hi] = bpmWindow(top.bpms);
    const inWindow = top.tracks.filter(t => t.bpm >= lo - 0.5 && t.bpm <= hi + 0.5);
    if (fills(inWindow, DEFAULT_SET_MINUTES)) add(`${top.spoken} ${lo}-${hi} bpm`, [[top.id]]);
    else if (fills(top.tracks, MIN_IDEA_MINUTES)) add(top.spoken, [[top.id]]);

    // 2. A journey from the calmer genre to the harder one. Only pair genres a DJ could
    //    actually mix between: median BPMs within about 15% (afro house at 122 into
    //    drum & bass at 174 is not a warm-up, it's a different night).
    const partner = genres.slice(1).find(g => Math.abs(g.median - top.median) <= Math.min(g.median, top.median) * PAIR_BPM_GAP);
    if (partner) {
      const [a, b] = [top, partner].sort((x, y) => x.median - y.median || x.energy - y.energy);
      if (fills([...a.tracks, ...b.tracks], MIN_IDEA_MINUTES)) add(`${a.spoken} warm-up into ${b.spoken}`, [[a.id], [b.id]]);
    } else if (fills(top.tracks, MIN_IDEA_MINUTES)) {
      add(`${top.spoken} warm-up into peak`, [[top.id], []]);
    }

    // 3. The third genre (or the second) as an opener, or a closing set
    const other = genres[2] ?? genres[1];
    if (other && fills(other.tracks, MIN_IDEA_MINUTES)) add(`${other.spoken} opener`, [[other.id]]);
    if (fills(top.tracks, MIN_IDEA_MINUTES)) add(`${top.spoken} closing set`, [[top.id]]);
  }

  // No usable Genre tags (or still room): go by BPM alone
  if (out.length < max) {
    const lowBpms = allBpms.slice(0, Math.max(1, Math.floor(allBpms.length * 0.4)));
    const highBpms = allBpms.slice(Math.floor(allBpms.length * 0.6));
    const [l1, h1] = bpmWindow(lowBpms);
    const [l2, h2] = bpmWindow(highBpms);
    if (l2 >= h1) add(`warm-up ${l1}-${h1} bpm into peak ${l2}-${h2} bpm`, [[], []]);
    const [lo, hi] = bpmWindow(allBpms);
    add(`${lo}-${hi} bpm`, [[]]);
    add('closing set', [[]]);
  }

  return out;
}
