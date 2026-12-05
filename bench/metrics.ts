// Quality measures for an ordered setlist. Everything is about what a DJ hears at each
// transition: does the key fit, how far does the tempo have to move, does the genre jump.
import type { Track } from '../src/lib/types';
import { getHarmonicRelationship, type SequencingMode } from '../src/lib/sequencer';

export type SeqMetrics = {
  tracks: number;
  transitions: number;
  /** key moves that clash in the chosen mode */
  clash: number;
  /** tempo moves bigger than the tolerance */
  bpmOver: number;
  /** both key and tempo fine: a transition a beginner can actually mix */
  mixable: number;
  /** tempo drops bigger than the tolerance */
  bigDrops: number;
  /** genre tag changes */
  genreSwitch: number;
  jumps: number[];
  /** transitions that clash with the expert key, when known for both tracks */
  trueKnown: number;
  trueClash: number;
};

export function compatible(a: string | null, b: string | null, mode: SequencingMode): boolean {
  const rel = getHarmonicRelationship(a, b);
  if (rel === 'SAME' || rel === 'RELATIVE' || rel === 'ADJACENT') return true;
  return mode === 'club' && (rel === 'PLUS_2' || rel === 'PLUS_7');
}

export function measure(
  seq: Track[],
  mode: SequencingMode,
  tol: number,
  truth?: Map<number, string>,
): SeqMetrics {
  const m: SeqMetrics = { tracks: seq.length, transitions: 0, clash: 0, bpmOver: 0, mixable: 0, bigDrops: 0, genreSwitch: 0, jumps: [], trueKnown: 0, trueClash: 0 };
  for (let i = 1; i < seq.length; i++) {
    const a = seq[i - 1];
    const b = seq[i];
    m.transitions++;
    const keyOk = compatible(a.camelotKey, b.camelotKey, mode);
    const pct = a.bpm > 0 && b.bpm > 0 ? ((b.bpm - a.bpm) / a.bpm) * 100 : 0;
    const bpmOk = Math.abs(pct) <= tol + 1e-9;
    if (!keyOk) m.clash++;
    if (!bpmOk) m.bpmOver++;
    if (keyOk && bpmOk) m.mixable++;
    if (pct < -tol) m.bigDrops++;
    if ((a.genre ?? '').toLowerCase() !== (b.genre ?? '').toLowerCase()) m.genreSwitch++;
    m.jumps.push(Math.abs(pct));
    if (truth) {
      const ta = truth.get(a.trackId);
      const tb = truth.get(b.trackId);
      if (ta && tb) {
        m.trueKnown++;
        if (!compatible(ta, tb, mode)) m.trueClash++;
      }
    }
  }
  return m;
}

export function quantile(xs: number[], q: number): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
}

/** Sum metrics over many playlists, so one long playlist doesn't hide many short ones. */
export function sum(all: SeqMetrics[]): SeqMetrics {
  const out: SeqMetrics = { tracks: 0, transitions: 0, clash: 0, bpmOver: 0, mixable: 0, bigDrops: 0, genreSwitch: 0, jumps: [], trueKnown: 0, trueClash: 0 };
  for (const m of all) {
    out.tracks += m.tracks; out.transitions += m.transitions; out.clash += m.clash; out.bpmOver += m.bpmOver;
    out.mixable += m.mixable; out.bigDrops += m.bigDrops; out.genreSwitch += m.genreSwitch;
    out.trueKnown += m.trueKnown; out.trueClash += m.trueClash;
    for (const j of m.jumps) out.jumps.push(j);
  }
  return out;
}

export const pct = (a: number, b: number) => (b === 0 ? 0 : (100 * a) / b);
