// Example prompts made from the tracks the user has selected, so the ideas under the
// prompt box fit their own music instead of being generic ("1 hour tech house 124-128 bpm"
// only shows up when the playlist actually has tech house around 124-128 BPM).
//
// Rule-based and local like the rest of the set builder: count the Genre tags, find where
// the BPMs bunch up, and size each idea to the music it would actually use (a "2 hours
// tech house" idea needs two hours of tech house, not two hours of anything). Every idea is run back
// through parsePrompt() and dropped if KeyArc wouldn't read it the way it was meant.
// Prompts stay in English because the prompt reader understands English DJ terms best.

import type { Track } from './types';
import { genreById, genresOfTag } from './genres';
import { densestWindow, parsePrompt, playedSeconds } from './setBuilder';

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

/** "60" -> "1 hour", "90" -> "90 min", "120" -> "2 hours". */
export function spokenLength(min: number): string {
  if (min === 60) return '1 hour';
  if (min >= 120 && min % 60 === 0) return `${min / 60} hours`;
  return `${min} min`;
}

/** The longest usual set length that the tracks can fill (with some slack), capped at `max`. */
function fitLength(availableMin: number, max: number): number | null {
  const usable = availableMin * 0.85;
  const steps = [120, 90, 60, 45, 30, 20].filter(m => m <= max);
  return steps.find(m => m <= usable) ?? null;
}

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

  const availableMin = minutesOf(usable);
  const long = fitLength(availableMin, 120);
  if (long === null) return [];
  const mid = fitLength(availableMin, 90) ?? long;
  const short = fitLength(availableMin, 45) ?? long;
  // How long a set these particular tracks can fill
  const lengthFor = (tracks: Track[], max: number) => fitLength(minutesOf(tracks), max);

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
    // 1. The main genre, where its BPMs bunch up (sized by the tracks in that window;
    //    if the window is too thin for a real set, leave the BPMs to the builder)
    const top = genres[0];
    const [lo, hi] = bpmWindow(top.bpms);
    const inWindow = lengthFor(top.tracks.filter(t => t.bpm >= lo - 0.5 && t.bpm <= hi + 0.5), 120);
    if (inWindow !== null && inWindow >= 45) add(`${spokenLength(inWindow)} ${top.spoken} ${lo}-${hi} bpm`, [[top.id]]);
    else {
      const topLen = lengthFor(top.tracks, 120);
      if (topLen !== null) add(`${spokenLength(topLen)} ${top.spoken}`, [[top.id]]);
    }

    // 2. A journey from the calmer genre to the harder one. Only pair genres a DJ could
    //    actually mix between: median BPMs within about 15% (afro house at 122 into
    //    drum & bass at 174 is not a warm-up, it's a different night).
    const partner = genres.slice(1).find(g => Math.abs(g.median - top.median) <= Math.min(g.median, top.median) * PAIR_BPM_GAP);
    if (partner) {
      const [a, b] = [top, partner].sort((x, y) => x.median - y.median || x.energy - y.energy);
      const len = lengthFor([...a.tracks, ...b.tracks], 90);
      if (len !== null) add(`${spokenLength(len)} ${a.spoken} warm-up into ${b.spoken}`, [[a.id], [b.id]]);
    } else {
      const len = lengthFor(top.tracks, 90);
      if (len !== null) add(`${spokenLength(len)} ${top.spoken} warm-up into peak`, [[top.id], []]);
    }

    // 3. Something shorter: the third genre (or the second) as an opener, or a closing set
    const other = genres[2] ?? genres[1];
    const otherLen = other ? lengthFor(other.tracks, 45) : null;
    if (other && otherLen !== null) add(`${spokenLength(otherLen)} ${other.spoken} opener`, [[other.id]]);
    const closeLen = lengthFor(top.tracks, 45);
    if (closeLen !== null) add(`${spokenLength(closeLen)} ${top.spoken} closing set`, [[top.id]]);
  }

  // No usable Genre tags (or still room): go by BPM alone
  if (out.length < max) {
    const lowBpms = allBpms.slice(0, Math.max(1, Math.floor(allBpms.length * 0.4)));
    const highBpms = allBpms.slice(Math.floor(allBpms.length * 0.6));
    const [l1, h1] = bpmWindow(lowBpms);
    const [l2, h2] = bpmWindow(highBpms);
    if (l2 >= h1) add(`${spokenLength(mid)} warm-up ${l1}-${h1} bpm into peak ${l2}-${h2} bpm`, [[], []]);
    const [lo, hi] = bpmWindow(allBpms);
    add(`${spokenLength(long)} ${lo}-${hi} bpm`, [[]]);
    add(`${spokenLength(short)} closing set`, [[]]);
  }

  return out;
}
