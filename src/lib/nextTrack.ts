// "What do I play next?": given one track, suggest ~3 follow-ups from the library,
// each with a different purpose so the DJ gets real choices, not three near-copies:
//
//   smooth - the safest blend: same key or one step round the wheel, nearly the same BPM
//   lift   - pushes the energy: +1/+2/+7 key move and/or a small BPM rise
//   switch - changes the colour without clashing: relative major/minor, or a compatible
//            track from a different genre
//
// If a slot can't be filled within the BPM tolerance, it falls back to the best remaining
// candidate ("closest"). Pure, local scoring: no AI model or network involved.

import type { Track } from './types';
import { getHarmonicRelationship, type HarmonicRelationship, type SequencingMode } from './sequencer';
import { harmonicScore } from './setBuilder';
import { genresOfTag } from './genres';

export type SuggestionKind = 'smooth' | 'lift' | 'switch' | 'closest';

export type Suggestion = {
  track: Track;
  kind: SuggestionKind;
  relationship: HarmonicRelationship | null;
  /** +1 / -1 for ADJACENT moves, else 0. */
  step: number;
  bpmDeltaPct: number;
  /** True when both tracks have a Genre tag and they share a genre. */
  sameGenre: boolean;
  /** True when the genre changes (both tagged, nothing in common). */
  genreChange: boolean;
};

export type SuggestOptions = {
  mode: SequencingMode;
  bpmTolerancePercent: number;
  /** Track ids to leave out (e.g. already in the set). */
  exclude?: Set<number>;
  count?: number;
};

function sharesGenre(a: Track, b: Track): boolean | null {
  if (!a.genre || !b.genre) return null;
  if (a.genre.toLowerCase() === b.genre.toLowerCase()) return true;
  const ga = genresOfTag(a.genre);
  const gb = genresOfTag(b.genre);
  if (ga.length === 0 || gb.length === 0) return false;
  return ga.some(g => gb.includes(g));
}

function adjacentStep(from: string, to: string): number {
  const a = parseInt(from, 10);
  const b = parseInt(to, 10);
  return (a % 12) + 1 === b ? 1 : -1;
}

type Cand = Suggestion & { base: number };

export function suggestNext(current: Track, library: Track[], options: SuggestOptions): Suggestion[] {
  const count = options.count ?? 3;
  if (!current.camelotKey || current.bpm <= 0) return [];
  const tol = Math.max(2, options.bpmTolerancePercent || 0);
  const exclude = options.exclude ?? new Set<number>();

  const cands: Cand[] = [];
  for (const t of library) {
    if (t.trackId === current.trackId || exclude.has(t.trackId)) continue;
    if (!t.camelotKey || t.bpm <= 0) continue;
    // Same recording under another TrackID (duplicates are common in big libraries)
    if (t.name === current.name && t.artist === current.artist) continue;
    const rel = getHarmonicRelationship(current.camelotKey, t.camelotKey);
    if (rel === 'INCOMPATIBLE' || rel === null) continue;
    const pct = ((t.bpm - current.bpm) / current.bpm) * 100;
    if (Math.abs(pct) > tol * 2) continue;
    const share = sharesGenre(current, t);
    const step = rel === 'ADJACENT' ? adjacentStep(current.camelotKey, t.camelotKey) : 0;
    let base = harmonicScore(current.camelotKey, t.camelotKey, 'club');
    base -= Math.abs(pct) <= tol ? Math.abs(pct) * 0.8 : 8 + (Math.abs(pct) - tol) * 4;
    base += (t.rating ?? 0) * 0.8;
    if (share === true) base += 4;
    if (t.artist && t.artist === current.artist) base -= 3;
    cands.push({
      track: t, kind: 'closest', relationship: rel, step, bpmDeltaPct: pct,
      sameGenre: share === true, genreChange: share === false, base,
    });
  }
  if (cands.length === 0) return [];

  const within = (c: Cand) => Math.abs(c.bpmDeltaPct) <= tol;
  const boostOk = options.mode === 'club';

  const pickers: [SuggestionKind, (c: Cand) => number | null][] = [
    ['smooth', c => {
      if (!within(c)) return null;
      if (c.relationship !== 'SAME' && c.relationship !== 'ADJACENT') return null;
      return c.base + (c.sameGenre ? 3 : 0) - Math.abs(c.bpmDeltaPct) * 2;
    }],
    ['lift', c => {
      if (c.bpmDeltaPct < -0.3 || c.bpmDeltaPct > tol) return null;
      const keyLift = c.relationship === 'PLUS_2' || c.relationship === 'PLUS_7' ? (boostOk ? 8 : 4) : c.relationship === 'ADJACENT' && c.step > 0 ? 5 : 0;
      const bpmLift = Math.min(c.bpmDeltaPct, 3) * 2;
      if (keyLift === 0 && c.bpmDeltaPct < 0.8) return null;
      if ((c.track.energyTag ?? 0) > 0 && (current.energyTag ?? 0) > 0 && c.track.energyTag! < current.energyTag!) return null;
      return c.base + keyLift + bpmLift + ((c.track.energyTag ?? 0) > (current.energyTag ?? 99) ? 4 : 0);
    }],
    ['switch', c => {
      if (!within(c)) return null;
      if (c.relationship === 'RELATIVE') return c.base + 6;
      if (c.genreChange && (c.relationship === 'SAME' || c.relationship === 'ADJACENT')) return c.base + 3;
      return null;
    }],
  ];

  const picked: Suggestion[] = [];
  const taken = new Set<number>();
  for (const [kind, rate] of pickers) {
    if (picked.length >= count) break;
    let best: Cand | null = null;
    let bestScore = -Infinity;
    for (const c of cands) {
      if (taken.has(c.track.trackId)) continue;
      const s = rate(c);
      if (s !== null && s > bestScore) { bestScore = s; best = c; }
    }
    if (best) {
      taken.add(best.track.trackId);
      picked.push(strip({ ...best, kind }));
    }
  }

  // Top up with the best remaining candidates
  if (picked.length < count) {
    const rest = cands.filter(c => !taken.has(c.track.trackId)).sort((a, b) => b.base - a.base);
    for (const c of rest) {
      if (picked.length >= count) break;
      taken.add(c.track.trackId);
      picked.push(strip({ ...c, kind: 'closest' }));
    }
  }
  return picked;
}

function strip(c: Cand): Suggestion {
  const { base: _base, ...s } = c;
  return s;
}
