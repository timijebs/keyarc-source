// Simple orderings to compare KeyArc against. All keep every track they are given.
import type { Track } from '../src/lib/types';
import type { SequencingMode } from '../src/lib/sequencer';
import { compatible } from './metrics';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled(tracks: Track[], seed = 1): Track[] {
  const r = rng(seed);
  const a = [...tracks];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const bpmSorted = (tracks: Track[]) => [...tracks].sort((a, b) => a.bpm - b.bpm);

/** Start slowest; next = closest-BPM track in a compatible key, else closest-BPM track of any key. */
export function camelotGreedy(tracks: Track[], mode: SequencingMode): Track[] {
  const left = bpmSorted(tracks);
  if (left.length === 0) return [];
  const out = [left.shift()!];
  while (left.length) {
    const cur = out[out.length - 1];
    let best = -1;
    let bestD = Infinity;
    let any = 0;
    let anyD = Infinity;
    for (let i = 0; i < left.length; i++) {
      const d = Math.abs(left[i].bpm - cur.bpm);
      if (d < anyD) { anyD = d; any = i; }
      if (d < bestD && compatible(cur.camelotKey, left[i].camelotKey, mode)) { bestD = d; best = i; }
    }
    out.push(left.splice(best >= 0 ? best : any, 1)[0]);
  }
  return out;
}
