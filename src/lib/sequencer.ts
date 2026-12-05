import type { Track } from './types';

export type SequencingMode = 'safe' | 'club';

export type SequencingOptions = {
  bpmTolerancePercent: number; // e.g., 4 (meaning 4%)
  mode: SequencingMode;
  strategy: 'forced' | 'pure';
  startTrackId?: number; // Optional pinned start
};

// Camelot wheel utilities
function getCamelotNumber(key: string): number {
  return parseInt(key.slice(0, -1), 10);
}

function getCamelotLetter(key: string): 'A' | 'B' {
  return key.slice(-1) as 'A' | 'B';
}

export type HarmonicRelationship = 'SAME' | 'RELATIVE' | 'ADJACENT' | 'PLUS_2' | 'PLUS_7' | 'INCOMPATIBLE';

export function getHarmonicRelationship(key1: string | null, key2: string | null): HarmonicRelationship | null {
  if (!key1 || !key2) return null;
  if (key1 === key2) return 'SAME';

  const n1 = getCamelotNumber(key1);
  const l1 = getCamelotLetter(key1);
  const n2 = getCamelotNumber(key2);
  const l2 = getCamelotLetter(key2);

  // Relative key (A/B flip)
  if (n1 === n2 && l1 !== l2) return 'RELATIVE';

  // Adjacent step (±1 around the wheel)
  const diff = Math.abs(n1 - n2);
  const isAdjacent = (diff === 1 || diff === 11) && l1 === l2;
  if (isAdjacent) return 'ADJACENT';

  // +2 Energy Boost (e.g., 5A -> 7A)
  const isPlus2 = ((n1 + 2) % 12 || 12) === n2 && l1 === l2;
  if (isPlus2) return 'PLUS_2';

  // +7 Energy Boost (e.g., 2A -> 9A)
  const isPlus7 = ((n1 + 7) % 12 || 12) === n2 && l1 === l2;
  if (isPlus7) return 'PLUS_7';

  return 'INCOMPATIBLE';
}

function isCompatible(key1: string, key2: string, mode: SequencingMode): boolean {
  const rel = getHarmonicRelationship(key1, key2);
  if (rel === 'SAME' || rel === 'RELATIVE' || rel === 'ADJACENT') return true;
  if (mode === 'club' && (rel === 'PLUS_2' || rel === 'PLUS_7')) return true;
  return false;
}

function isBpmCompatible(bpm1: number, bpm2: number, tolerancePercent: number): boolean {
  if (bpm1 === 0 || bpm2 === 0) return true; // If unknown BPM, allow
  const diff = Math.abs(bpm1 - bpm2);
  const percentDiff = (diff / bpm1) * 100;
  return percentDiff <= tolerancePercent;
}

function getCompatibleKeys(key: string, mode: SequencingMode): string[] {
  const n = getCamelotNumber(key);
  const l = getCamelotLetter(key);
  const comp = [key]; // SAME
  comp.push(`${n}${l === 'A' ? 'B' : 'A'}`); // RELATIVE
  comp.push(`${((n + 10) % 12) + 1}${l}`); // -1 ADJACENT
  comp.push(`${(n % 12) + 1}${l}`); // +1 ADJACENT
  
  if (mode === 'club') {
    comp.push(`${((n + 1) % 12) + 1}${l}`); // PLUS_2
    comp.push(`${((n + 6) % 12) + 1}${l}`); // PLUS_7
  }
  return comp;
}

/**
 * Longest setlist a sort makes. Matches the app's limit for sorting (bigger selections
 * build a set instead), so "Every track" really keeps every track of anything it sorts.
 */
export const MAX_SET_TRACKS = 1000;

/** Extra setlists shorter than this share of the first one aren't offered. */
const MIN_ALTERNATIVE_SHARE = 0.2;

/** How many opening tracks (slowest first) the search tries. */
const START_CANDIDATES = 200;
/** How many of the best walks get the (slower) repair pass before the final pick. */
const REPAIR_TOP = 8;

// How the sort works (simple and auditable: greedy walk + local repair)
//
// 1. Greedy walk. From an opening track, repeatedly step to an unused track whose key fits
//    (same / relative / ±1, plus +2 / +7 in Energy boost) and whose BPM is within the
//    tolerance, preferring a small BPM rise, then the smallest BPM change.
// 2. Many openings. The walk runs from up to 200 of the slowest tracks (stopping early once
//    one walk takes every track); walks are scored (fitting moves up, clashes and BPM drops
//    down) and the best few move on.
// 3. Repair. A walk dead-ends while tracks are left over, so each left-over track is slotted
//    in wherever it fits between two neighbours (or at either end) without breaking a single
//    move, repeated until nothing more fits. On 467 real playlists (bench/) this lifted
//    "Best matches" from 26% to 32% of a mixed pop/rap/rock playlist and from 47% to 72% of
//    an EDM one, still with zero clashes.
// 4. Every track = the best walk, then what's left as further fitting runs, each slotted in
//    as a block where its two joins cost least. Only the joins can clash, instead of every
//    dead end jumping to the closest BPM whatever the key (key clashes down by a third to a half).

type Ctx = {
  trackMap: Map<number, Track>;
  buckets: Map<string, Track[]>;
  options: SequencingOptions;
};

function fits(a: Track, b: Track, options: SequencingOptions): boolean {
  return isCompatible(a.camelotKey!, b.camelotKey!, options.mode) && isBpmCompatible(a.bpm, b.bpm, options.bpmTolerancePercent);
}

/** Tracks in `available` that fit after `from`. */
function nextOptions(from: Track, ctx: Ctx, available: (id: number) => boolean): Track[] {
  const out: Track[] = [];
  for (const key of getCompatibleKeys(from.camelotKey!, ctx.options.mode)) {
    const bucket = ctx.buckets.get(key);
    if (!bucket) continue;
    for (const t of bucket) {
      if (available(t.trackId) && isBpmCompatible(from.bpm, t.bpm, ctx.options.bpmTolerancePercent)) out.push(t);
    }
  }
  return out;
}

/** Step 1: one greedy walk from `startTrackId` over the tracks in `pool` (ids). */
function greedyWalk(startTrackId: number, ctx: Ctx, pool: Set<number>): number[] {
  const sequence: number[] = [startTrackId];
  const visited = new Set<number>([startTrackId]);
  const available = (id: number) => pool.has(id) && !visited.has(id);
  let current = ctx.trackMap.get(startTrackId)!;

  while (sequence.length < MAX_SET_TRACKS) {
    const options = nextOptions(current, ctx, available);
    if (options.length === 0) break;
    // Favour a slightly rising BPM, then the smallest BPM change.
    let best = options[0];
    for (const t of options) if (closerRise(current, t, best)) best = t;
    sequence.push(best.trackId);
    visited.add(best.trackId);
    current = best;
  }
  return sequence;
}

/** True when `a` is a better next step from `from` than `b`: rising beats falling, then smaller change. */
function closerRise(from: Track, a: Track, b: Track): boolean {
  const da = a.bpm - from.bpm;
  const db = b.bpm - from.bpm;
  if ((da >= 0) !== (db >= 0)) return da >= 0;
  return Math.abs(da) < Math.abs(db);
}

/**
 * Step 3: slot left-over tracks into a walk wherever they fit between two neighbours or at
 * either end, without creating a single clash or out-of-tolerance move. A pinned opening
 * track stays first. Where several gaps fit, the one with the smallest BPM detour wins.
 */
function repairWalk(sequence: number[], ctx: Ctx, pool: Set<number>, pinnedStart: boolean): number[] {
  const seq = sequence.map(id => ctx.trackMap.get(id)!);
  const used = new Set(sequence);
  let left = [...pool].filter(id => !used.has(id)).map(id => ctx.trackMap.get(id)!);
  const o = ctx.options;
  let changed = true;
  while (changed && left.length > 0 && seq.length < MAX_SET_TRACKS) {
    changed = false;
    const still: Track[] = [];
    for (const t of left) {
      if (seq.length >= MAX_SET_TRACKS) { still.push(t); continue; }
      let bestPos = -1;
      let bestCost = Infinity;
      if (!pinnedStart && fits(t, seq[0], o)) {
        bestPos = 0;
        bestCost = Math.abs(seq[0].bpm - t.bpm) + (t.bpm > seq[0].bpm ? 0.5 : 0);
      }
      for (let i = 0; i < seq.length - 1; i++) {
        const a = seq[i];
        const b = seq[i + 1];
        if (!fits(a, t, o) || !fits(t, b, o)) continue;
        // Extra BPM travel this detour adds, so the BPM line stays as smooth as it was.
        const cost = Math.abs(t.bpm - a.bpm) + Math.abs(b.bpm - t.bpm) - Math.abs(b.bpm - a.bpm);
        if (cost < bestCost) { bestCost = cost; bestPos = i + 1; }
      }
      const last = seq[seq.length - 1];
      if (fits(last, t, o)) {
        const cost = Math.abs(t.bpm - last.bpm) + (t.bpm < last.bpm ? 0.5 : 0);
        if (cost < bestCost) { bestCost = cost; bestPos = seq.length; }
      }
      if (bestPos >= 0) {
        seq.splice(bestPos, 0, t);
        changed = true;
      } else {
        still.push(t);
      }
    }
    left = still;
  }
  return seq.map(t => t.trackId);
}

function scoreSequence(sequence: number[], trackMap: Map<number, Track>, options: SequencingOptions): number {
  let score = 0;
  for (let i = 1; i < sequence.length; i++) {
    const t1 = trackMap.get(sequence[i - 1])!;
    const t2 = trackMap.get(sequence[i])!;

    const rel = getHarmonicRelationship(t1.camelotKey, t2.camelotKey);
    const isHarmonic = (rel === 'SAME' || rel === 'RELATIVE' || rel === 'ADJACENT' || (options.mode === 'club' && (rel === 'PLUS_2' || rel === 'PLUS_7')));

    if (!isHarmonic) score -= 100;
    else {
      score += 10;
      if (rel === 'PLUS_2') score += 2;
      if (rel === 'PLUS_7') score += 5;
    }

    const bpmDiff = t2.bpm - t1.bpm;
    if (bpmDiff < 0) score -= Math.abs(bpmDiff);
    else score -= bpmDiff * 0.5;
  }
  return score;
}

type Walk = { seq: number[]; score: number };

/** Steps 1-3 over `pool`: the best repaired walks, best first. */
function bestWalks(ctx: Ctx, pool: Set<number>, startIds: number[], pinnedStart: boolean, repairTop = REPAIR_TOP): Walk[] {
  const raw: Walk[] = [];
  const full = Math.min(pool.size, MAX_SET_TRACKS);
  for (const id of startIds) {
    const seq = greedyWalk(id, ctx, pool);
    raw.push({ seq, score: scoreSequence(seq, ctx.trackMap, ctx.options) });
    // A walk that already takes every track can't be beaten on length, and no other walk
    // could be a different enough alternative: stop (dense playlists went from ~5 s to ms).
    if (seq.length >= full) break;
  }
  raw.sort((a, b) => b.score - a.score);
  // Repair the best few, plus the best walks that look different from them, so the
  // alternative setlists get repaired too.
  const toRepair: Walk[] = [];
  for (const w of raw) {
    if (toRepair.length >= repairTop) break;
    toRepair.push(w);
  }
  const repaired = toRepair.map(w => {
    const seq = repairWalk(w.seq, ctx, pool, pinnedStart);
    return { seq, score: scoreSequence(seq, ctx.trackMap, ctx.options) };
  });
  const rest = raw.slice(toRepair.length);
  return [...repaired, ...rest].sort((a, b) => b.score - a.score);
}

/**
 * Step 4: how bad one move is (0 = perfect). A key clash weighs like a BPM jump 6% past the
 * tolerance; inside the tolerance a BPM change costs a little, a drop a bit more.
 */
function moveCost(a: Track, b: Track, options: SequencingOptions): number {
  const pct = (Math.abs(b.bpm - a.bpm) / a.bpm) * 100;
  const tol = options.bpmTolerancePercent;
  let c = isCompatible(a.camelotKey!, b.camelotKey!, options.mode) ? 0 : 6;
  c += pct <= tol ? pct * 0.1 : 3 + (pct - tol);
  if (b.bpm < a.bpm) c += 0.2;
  return c;
}

/**
 * Every track: the best walk, then what's left as further fitting runs (each repaired too),
 * then each run slotted in as a block wherever its two joins cost least. Only the joins can
 * clash or jump in BPM; everything inside a run is a fitting move.
 */
function everyTrack(ctx: Ctx, validTracks: Track[], first: number[], pinnedStart: boolean): number[] {
  const o = ctx.options;
  const runs: number[][] = [];
  const used = new Set(first);
  for (;;) {
    const pool = new Set(validTracks.filter(t => !used.has(t.trackId)).map(t => t.trackId));
    if (pool.size === 0) break;
    const starts = [...pool].map(id => ctx.trackMap.get(id)!).sort((a, b) => a.bpm - b.bpm).slice(0, 20).map(t => t.trackId);
    const run = bestWalks(ctx, pool, starts, false, 2)[0].seq;
    runs.push(run);
    for (const id of run) used.add(id);
  }
  const seq = first.map(id => ctx.trackMap.get(id)!);
  // Biggest runs first: they shape the set, small ones fill in.
  runs.sort((a, b) => b.length - a.length);
  for (const ids of runs) {
    const run = ids.map(id => ctx.trackMap.get(id)!);
    const head = run[0];
    const tail = run[run.length - 1];
    let bestPos = seq.length;
    let bestCost = moveCost(seq[seq.length - 1], head, o);
    if (!pinnedStart) {
      const c = moveCost(tail, seq[0], o);
      if (c < bestCost) { bestCost = c; bestPos = 0; }
    }
    for (let i = 0; i < seq.length - 1; i++) {
      const c = moveCost(seq[i], head, o) + moveCost(tail, seq[i + 1], o) - moveCost(seq[i], seq[i + 1], o);
      if (c < bestCost) { bestCost = c; bestPos = i + 1; }
    }
    seq.splice(bestPos, 0, ...run);
  }
  return seq.map(t => t.trackId);
}

export type SequenceResult = {
  sequences: number[][];
  wasCapped: boolean;
};

export function sequenceTracks(tracks: Track[], options: SequencingOptions): SequenceResult {
  const validTracks = tracks.filter(t => t.camelotKey && t.bpm > 0);
  const invalidTracks = tracks.filter(t => !t.camelotKey || t.bpm === 0);
  const invalidTrackIds = invalidTracks.map(t => t.trackId);

  if (validTracks.length === 0) return { sequences: [invalidTrackIds], wasCapped: false };

  const trackMap = new Map<number, Track>();
  const buckets = new Map<string, Track[]>();

  for (const t of validTracks) {
    trackMap.set(t.trackId, t);
    if (!buckets.has(t.camelotKey!)) buckets.set(t.camelotKey!, []);
    buckets.get(t.camelotKey!)!.push(t);
  }

  for (const bucket of buckets.values()) {
    bucket.sort((a, b) => a.bpm - b.bpm);
  }

  const ctx: Ctx = { trackMap, buckets, options };
  const pool = new Set(trackMap.keys());
  const pinned = options.startTrackId !== undefined && trackMap.has(options.startTrackId);
  const startIds = pinned
    ? [options.startTrackId!]
    : [...validTracks].sort((a, b) => a.bpm - b.bpm).slice(0, START_CANDIDATES).map(t => t.trackId);

  const walks = bestWalks(ctx, pool, startIds, pinned);
  const wasCapped = walks[0].seq.length >= MAX_SET_TRACKS && validTracks.length > MAX_SET_TRACKS;

  if (options.strategy === 'forced') {
    // "Every track" means every track: ones without a key or BPM go at the end, as in Best matches
    const all = everyTrack(ctx, validTracks, walks[0].seq, pinned);
    return { sequences: [[...all, ...invalidTrackIds]], wasCapped };
  }

  if (pinned) return { sequences: [walks[0].seq], wasCapped };

  const topDistinct: number[][] = [];
  for (const { seq } of walks) {
    if (topDistinct.length >= 3) break;

    let isDistinct = true;
    for (const existing of topDistinct) {
      const existingSet = new Set(existing);
      let overlapCount = 0;
      for (const id of seq) {
        if (existingSet.has(id)) overlapCount++;
      }
      if (overlapCount / seq.length > 0.6) {
        isDistinct = false;
        break;
      }
    }

    if (isDistinct) topDistinct.push(seq);
  }

  // A second or third setlist only earns a tab if it's a real alternative: one a fifth the
  // length of the first (9 tracks next to 201) is a leftover cluster, not a choice.
  const minAlternative = topDistinct[0].length * MIN_ALTERNATIVE_SHARE;
  const offered = topDistinct.filter((seq, i) => i === 0 || seq.length >= minAlternative);

  // Tracks without a key or BPM are NOT added here: they can't be placed in key, and adding
  // them to every setlist put the same unanalysed tracks at the end of all three. The app
  // lists them under "left out" (marked "no key/BPM"), one click from being added.
  return { sequences: offered, wasCapped };
}

export type SortAlternatives = {
  /** Length of the first setlist with Energy boost (+2/+7 allowed), when the current mode is Smooth. */
  boost?: number;
  /** Every track: how many tracks it keeps, and how many neighbours clash in key in the current mode. */
  every: { kept: number; clashes: number };
};

/**
 * What the other settings would keep, for a Best matches sort that left a lot out.
 * Shown as one-click offers ("Keep 114 with Energy boost") instead of leaving the DJ
 * to discover the Options panel. Same engine, same tolerance, nothing new.
 */
export function sortAlternatives(tracks: Track[], options: SequencingOptions): SortAlternatives {
  const byId = new Map(tracks.map(t => [t.trackId, t]));
  const out: SortAlternatives = { every: { kept: 0, clashes: 0 } };
  if (options.mode === 'safe') {
    const club = sequenceTracks(tracks, { ...options, mode: 'club', strategy: 'pure' });
    out.boost = club.sequences[0]?.length ?? 0;
  }
  const every = sequenceTracks(tracks, { ...options, strategy: 'forced' }).sequences[0] ?? [];
  let clashes = 0;
  for (let i = 1; i < every.length; i++) {
    const a = byId.get(every[i - 1])?.camelotKey;
    const b = byId.get(every[i])?.camelotKey;
    if (a && b && !isCompatible(a, b, options.mode)) clashes++;
  }
  out.every = { kept: every.length, clashes };
  return out;
}

/**
 * 12.2 Mini energy curve. Energy starts at 50 and accumulates BPM changes
 * (1 BPM = 1 point) plus bonuses for +2 / +7 key boosts, then is normalised to 0-100.
 * Tracks with unknown BPM (0) carry the previous score forward instead of
 * registering as a huge drop, and are compared against the last track with a known BPM.
 */
export function calculateEnergyCurve(tracks: Track[]): number[] {
  if (tracks.length === 0) return [];
  if (tracks.length === 1) return [50];

  const rawScores: number[] = [50];
  let currentScore = 50;
  let lastKnown: Track | null = tracks[0].bpm > 0 ? tracks[0] : null;

  for (let i = 1; i < tracks.length; i++) {
    const curr = tracks[i];

    if (curr.bpm > 0) {
      if (lastKnown) {
        // BPM Delta (1 BPM = 1 Energy Point)
        currentScore += curr.bpm - lastKnown.bpm;

        // Harmonic Boosts
        const rel = getHarmonicRelationship(lastKnown.camelotKey, curr.camelotKey);
        if (rel === 'PLUS_2') currentScore += 5;
        if (rel === 'PLUS_7') currentScore += 10;
      }
      lastKnown = curr;
    }

    rawScores.push(currentScore);
  }

  // Normalize to 0-100% (loop instead of spread to stay safe on long lists)
  let min = Infinity;
  let max = -Infinity;
  for (const s of rawScores) {
    if (s < min) min = s;
    if (s > max) max = s;
  }

  if (max === min) {
    return rawScores.map(() => 50);
  }

  return rawScores.map(score => ((score - min) / (max - min)) * 100);
}
