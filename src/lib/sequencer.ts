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

function buildSequence(
  startTrackId: number, 
  trackMap: Map<number, Track>, 
  buckets: Map<string, Track[]>,
  allValidTracksSorted: Track[],
  options: SequencingOptions
): { sequence: number[], wasCapped: boolean } {
  const sequence: number[] = [startTrackId];
  const visited = new Set<number>([startTrackId]);
  let currentTrackId = startTrackId;
  let wasCapped = false;

  while (sequence.length < MAX_SET_TRACKS) {
    const currentTrack = trackMap.get(currentTrackId)!;
    const compatibleKeys = getCompatibleKeys(currentTrack.camelotKey!, options.mode);
    
    const unvisited: number[] = [];
    for (const key of compatibleKeys) {
      const bucket = buckets.get(key);
      if (!bucket) continue;
      for (const t of bucket) {
        if (!visited.has(t.trackId) && isBpmCompatible(currentTrack.bpm, t.bpm, options.bpmTolerancePercent)) {
          unvisited.push(t.trackId);
        }
      }
    }
    
    if (unvisited.length === 0) {
      if (options.strategy === 'pure') break;
      
      // FORCED MODE: O(log N) outward binary search for closest BPM
      let left = 0;
      let right = allValidTracksSorted.length - 1;
      let mid = 0;
      while (left <= right) {
        mid = Math.floor((left + right) / 2);
        if (allValidTracksSorted[mid].bpm === currentTrack.bpm) break;
        else if (allValidTracksSorted[mid].bpm < currentTrack.bpm) left = mid + 1;
        else right = mid - 1;
      }

      let bestDiff = Infinity;
      let bestTrackId = -1;
      let searchOffset = 0;

      while (true) {
        let foundAny = false;
        let minPossibleDiff = Infinity;
        
        const idxLeft = mid - searchOffset;
        if (idxLeft >= 0) {
          foundAny = true;
          const t = allValidTracksSorted[idxLeft];
          const diff = Math.abs(t.bpm - currentTrack.bpm);
          minPossibleDiff = Math.min(minPossibleDiff, diff);
          if (!visited.has(t.trackId) && diff < bestDiff) {
            bestDiff = diff;
            bestTrackId = t.trackId;
          }
        }
        
        if (searchOffset > 0) {
          const idxRight = mid + searchOffset;
          if (idxRight < allValidTracksSorted.length) {
            foundAny = true;
            const t = allValidTracksSorted[idxRight];
            const diff = Math.abs(t.bpm - currentTrack.bpm);
            minPossibleDiff = Math.min(minPossibleDiff, diff);
            if (!visited.has(t.trackId) && diff < bestDiff) {
              bestDiff = diff;
              bestTrackId = t.trackId;
            }
          }
        }
        
        if (bestTrackId !== -1 && minPossibleDiff >= bestDiff) break;
        if (!foundAny) break;
        searchOffset++;
      }

      if (bestTrackId === -1) break;
      sequence.push(bestTrackId);
      visited.add(bestTrackId);
      currentTrackId = bestTrackId;
      continue;
    }

    // Sort unvisited to find the best match (favor slightly rising BPMs)
    unvisited.sort((a, b) => {
      const tA = trackMap.get(a)!;
      const tB = trackMap.get(b)!;
      const diffA = tA.bpm - currentTrack.bpm;
      const diffB = tB.bpm - currentTrack.bpm;
      const isUpA = diffA >= 0;
      const isUpB = diffB >= 0;
      if (isUpA && !isUpB) return -1;
      if (!isUpA && isUpB) return 1;
      return Math.abs(diffA) - Math.abs(diffB);
    });

    const nextTrackId = unvisited[0];
    sequence.push(nextTrackId);
    visited.add(nextTrackId);
    currentTrackId = nextTrackId;
  }
  
  if (sequence.length === MAX_SET_TRACKS) {
    // If there were more tracks available, mark as capped
    if (sequence.length < trackMap.size) wasCapped = true;
  }
  
  return { sequence, wasCapped };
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

  const allValidTracksSorted = [...validTracks].sort((a, b) => a.bpm - b.bpm);

  if (options.startTrackId) {
    const res = buildSequence(options.startTrackId, trackMap, buckets, allValidTracksSorted, options);
    return { sequences: [res.sequence], wasCapped: res.wasCapped };
  }

  const candidates = [...allValidTracksSorted].slice(0, 200);
  
  type ScoredSequence = { seq: number[], score: number, wasCapped: boolean };
  const allSequences: ScoredSequence[] = [];

  for (const candidate of candidates) {
    const res = buildSequence(candidate.trackId, trackMap, buckets, allValidTracksSorted, options);
    const score = scoreSequence(res.sequence, trackMap, options);
    allSequences.push({ seq: res.sequence, score, wasCapped: res.wasCapped });
  }

  allSequences.sort((a, b) => b.score - a.score);

  if (options.strategy === 'forced') {
    // "Every track" means every track: ones without a key or BPM go at the end, as in Best matches
    return { sequences: [[...allSequences[0].seq, ...invalidTrackIds]], wasCapped: allSequences[0].wasCapped };
  }

  const topDistinct: number[][] = [];
  let finalWasCapped = false;
  
  for (const { seq, wasCapped } of allSequences) {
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

    if (isDistinct) {
      topDistinct.push(seq);
      finalWasCapped = finalWasCapped || wasCapped;
    }
  }

  if (topDistinct.length === 0 && allSequences.length > 0) {
    topDistinct.push(allSequences[0].seq);
    finalWasCapped = allSequences[0].wasCapped;
  }

  // A second or third setlist only earns a tab if it's a real alternative: one a fifth the
  // length of the first (9 tracks next to 201) is a leftover cluster, not a choice.
  const minAlternative = topDistinct[0].length * MIN_ALTERNATIVE_SHARE;
  const offered = topDistinct.filter((seq, i) => i === 0 || seq.length >= minAlternative);

  // Tracks without a key or BPM are NOT added here: they can't be placed in key, and adding
  // them to every setlist put the same unanalysed tracks at the end of all three. The app
  // lists them under "left out" (marked "no key/BPM"), one click from being added.
  return { sequences: offered, wasCapped: finalWasCapped };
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
