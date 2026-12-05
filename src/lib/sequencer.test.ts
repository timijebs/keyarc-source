import { describe, it, expect } from 'vitest';
import {
  getHarmonicRelationship,
  sequenceTracks,
  calculateEnergyCurve,
  sortAlternatives,
  type SequencingOptions,
} from './sequencer';
import type { Track } from './types';

function track(trackId: number, camelotKey: string | null, bpm: number): Track {
  return { trackId, name: `Track ${trackId}`, artist: 'Test', bpm, tonalityRaw: camelotKey ?? '', camelotKey };
}

const safePure: SequencingOptions = { bpmTolerancePercent: 6, mode: 'safe', strategy: 'pure' };

function isHarmonicStep(a: Track, b: Track, mode: 'safe' | 'club'): boolean {
  const rel = getHarmonicRelationship(a.camelotKey, b.camelotKey);
  if (rel === 'SAME' || rel === 'RELATIVE' || rel === 'ADJACENT') return true;
  return mode === 'club' && (rel === 'PLUS_2' || rel === 'PLUS_7');
}

describe('getHarmonicRelationship', () => {
  it('returns null when either key is missing', () => {
    expect(getHarmonicRelationship(null, '8A')).toBeNull();
    expect(getHarmonicRelationship('8A', null)).toBeNull();
  });

  it('detects the same key', () => {
    expect(getHarmonicRelationship('8A', '8A')).toBe('SAME');
  });

  it('detects relative major/minor (A/B flip)', () => {
    expect(getHarmonicRelationship('8A', '8B')).toBe('RELATIVE');
    expect(getHarmonicRelationship('1B', '1A')).toBe('RELATIVE');
  });

  it('detects adjacent steps in both directions', () => {
    expect(getHarmonicRelationship('8A', '9A')).toBe('ADJACENT');
    expect(getHarmonicRelationship('8A', '7A')).toBe('ADJACENT');
  });

  it('wraps adjacency around the wheel (12 <-> 1)', () => {
    expect(getHarmonicRelationship('12A', '1A')).toBe('ADJACENT');
    expect(getHarmonicRelationship('1B', '12B')).toBe('ADJACENT');
  });

  it('detects +2 energy boosts, including wraparound', () => {
    expect(getHarmonicRelationship('5A', '7A')).toBe('PLUS_2');
    expect(getHarmonicRelationship('11B', '1B')).toBe('PLUS_2');
    expect(getHarmonicRelationship('10A', '12A')).toBe('PLUS_2');
  });

  it('detects +7 energy boosts, including wraparound', () => {
    expect(getHarmonicRelationship('2A', '9A')).toBe('PLUS_7');
    expect(getHarmonicRelationship('6B', '1B')).toBe('PLUS_7');
    expect(getHarmonicRelationship('5A', '12A')).toBe('PLUS_7');
  });

  it('treats a diagonal move (number and letter change) as incompatible', () => {
    expect(getHarmonicRelationship('8A', '9B')).toBe('INCOMPATIBLE');
  });

  it('treats distant keys as incompatible', () => {
    expect(getHarmonicRelationship('8A', '2A')).toBe('INCOMPATIBLE');
    // -2 is not an energy boost
    expect(getHarmonicRelationship('7A', '5A')).toBe('INCOMPATIBLE');
  });
});

describe('sequenceTracks', () => {
  it('returns invalid tracks as-is when no track has a key and BPM', () => {
    const tracks = [track(1, null, 120), track(2, '8A', 0)];
    expect(sequenceTracks(tracks, safePure)).toEqual({ sequences: [[1, 2]], wasCapped: false });
  });

  it('walks a harmonic chain in Safe mode', () => {
    const tracks = [track(1, '8A', 124), track(2, '9A', 125), track(3, '10A', 126), track(4, '11A', 127)];
    const { sequences } = sequenceTracks(tracks, safePure);
    const best = sequences[0];

    expect(best).toHaveLength(4);
    expect(new Set(best)).toEqual(new Set([1, 2, 3, 4]));

    const byId = new Map(tracks.map(t => [t.trackId, t]));
    for (let i = 1; i < best.length; i++) {
      expect(isHarmonicStep(byId.get(best[i - 1])!, byId.get(best[i])!, 'safe')).toBe(true);
    }
  });

  it('never repeats a track and never invents TrackIDs', () => {
    const keys = ['1A', '2A', '3A', '1B', '2B', '12A', '11A', '5A', '6B', '7A'];
    const tracks = keys.map((k, i) => track(100 + i, k, 120 + i));
    const ids = new Set(tracks.map(t => t.trackId));

    for (const strategy of ['pure', 'forced'] as const) {
      for (const mode of ['safe', 'club'] as const) {
        const { sequences } = sequenceTracks(tracks, { bpmTolerancePercent: 6, mode, strategy });
        for (const seq of sequences) {
          expect(new Set(seq).size).toBe(seq.length);
          for (const id of seq) expect(ids.has(id)).toBe(true);
        }
      }
    }
  });

  it('respects the pinned start track', () => {
    const tracks = [track(1, '8A', 124), track(2, '9A', 125), track(3, '10A', 126)];
    const { sequences } = sequenceTracks(tracks, { ...safePure, startTrackId: 3 });
    expect(sequences).toHaveLength(1);
    expect(sequences[0][0]).toBe(3);
  });

  it('does not step outside the BPM tolerance in Pure mode', () => {
    // Same key, but 140 BPM is ~16.7% above 120, outside a 6% tolerance.
    const tracks = [track(1, '8A', 120), track(2, '8A', 140)];
    const { sequences } = sequenceTracks(tracks, { ...safePure, startTrackId: 1 });
    expect(sequences[0]).toEqual([1]);
  });

  it('only uses +2/+7 jumps in Club mode', () => {
    // 5A -> 7A is a +2 energy boost: blocked in Safe, allowed in Club.
    const tracks = [track(1, '5A', 124), track(2, '7A', 125)];
    expect(sequenceTracks(tracks, { ...safePure, startTrackId: 1 }).sequences[0]).toEqual([1]);
    expect(sequenceTracks(tracks, { ...safePure, mode: 'club', startTrackId: 1 }).sequences[0]).toEqual([1, 2]);
  });

  it('bridges a dead end in Forced mode using the closest BPM', () => {
    // From 8A there is no harmonic neighbour; Forced mode should still include
    // every track, picking the closest BPM next (track 3 at 125 over track 2 at 140).
    const tracks = [track(1, '8A', 124), track(2, '2A', 140), track(3, '3B', 125)];
    const { sequences } = sequenceTracks(tracks, { bpmTolerancePercent: 6, mode: 'safe', strategy: 'forced', startTrackId: 1 });
    expect(sequences[0]).toEqual([1, 3, 2]);
  });

  it('prefers a slightly rising BPM over a falling one', () => {
    const tracks = [track(1, '8A', 124), track(2, '8A', 123), track(3, '8A', 126)];
    const { sequences } = sequenceTracks(tracks, { ...safePure, startTrackId: 1 });
    expect(sequences[0].slice(0, 2)).toEqual([1, 3]);
  });

  it('leaves tracks without a key or BPM out of Best matches setlists (the app lists them)', () => {
    const tracks = [track(1, '8A', 124), track(2, '9A', 125), track(3, null, 126), track(4, '10A', 0)];
    const { sequences } = sequenceTracks(tracks, safePure);
    expect(sequences.length).toBeGreaterThan(0);
    for (const seq of sequences) {
      expect(seq).not.toContain(3);
      expect(seq).not.toContain(4);
    }
  });

  it('does not offer a tiny leftover cluster as another setlist', () => {
    // 30 house tracks that chain together, plus 3 hip-hop tracks at 80 BPM on their own
    const house = Array.from({ length: 30 }, (_, i) => track(100 + i, ['8A', '9A', '8B'][i % 3], 120 + i * 0.1));
    const hiphop = [track(1, '3A', 80), track(2, '3A', 80.5), track(3, '3B', 81)];
    const { sequences } = sequenceTracks([...house, ...hiphop], safePure);
    for (const seq of sequences.slice(1)) expect(seq.length).toBeGreaterThanOrEqual(sequences[0].length * 0.2);
    expect(sequences.some(seq => seq.length === 3)).toBe(false);
  });

  it('keeps every track in Every track mode, past the old 500-track cap', () => {
    const keys = ['8A', '9A', '10A', '8B', '9B', '3A'];
    const tracks = Array.from({ length: 736 }, (_, i) => track(1000 + i, keys[i % keys.length], 90 + (i % 80)));
    const { sequences, wasCapped } = sequenceTracks(tracks, { bpmTolerancePercent: 4, mode: 'safe', strategy: 'forced' });
    expect(sequences[0]).toHaveLength(736);
    expect(new Set(sequences[0]).size).toBe(736);
    expect(wasCapped).toBe(false);
  });

  it('keeps tracks without a key or BPM in Forced mode too, at the end', () => {
    const tracks = [track(1, '8A', 124), track(2, '2A', 140), track(3, null, 126), track(4, '10A', 0)];
    const { sequences } = sequenceTracks(tracks, { bpmTolerancePercent: 6, mode: 'safe', strategy: 'forced' });
    expect(sequences).toHaveLength(1);
    expect(sequences[0]).toHaveLength(4);
    expect(sequences[0].slice(-2)).toEqual([3, 4]);
  });

  it('slots tracks a greedy walk strands back in where they fit (repair)', () => {
    // Every greedy walk here dead-ends with tracks left over (the old sort kept 4 of 6).
    // Repair slots the rest between neighbours they fit, so all 6 are kept with no clash.
    const tracks = [track(1, '8A', 121), track(2, '5B', 124), track(3, '7A', 125), track(4, '6A', 126), track(5, '5A', 121), track(6, '7A', 127)];
    const best = sequenceTracks(tracks, { bpmTolerancePercent: 4, mode: 'safe', strategy: 'pure' }).sequences[0];
    expect(best).toHaveLength(6);
    const byId = new Map(tracks.map(t => [t.trackId, t]));
    for (let i = 1; i < best.length; i++) {
      const a = byId.get(best[i - 1])!;
      const b = byId.get(best[i])!;
      expect(isHarmonicStep(a, b, 'safe')).toBe(true);
      expect(Math.abs(b.bpm - a.bpm) / a.bpm).toBeLessThanOrEqual(0.04);
    }
  });

  it('keeps a pinned opening track first even when repair adds tracks', () => {
    const tracks = [track(1, '8A', 121), track(2, '5B', 124), track(3, '7A', 125), track(4, '6A', 126), track(5, '5A', 121), track(6, '7A', 127)];
    const best = sequenceTracks(tracks, { bpmTolerancePercent: 4, mode: 'safe', strategy: 'pure', startTrackId: 4 }).sequences[0];
    expect(best[0]).toBe(4);
  });

  it('prefers a fitting key over the closest BPM in Every track mode', () => {
    // Jumping to the closest BPM whatever the key clashed twice here; there is an order
    // that keeps all 6 with no clash at all.
    const tracks = [track(1, '8A', 127), track(2, '5A', 121), track(3, '6A', 122), track(4, '7A', 121), track(5, '4A', 128), track(6, '3A', 126)];
    const seq = sequenceTracks(tracks, { bpmTolerancePercent: 4, mode: 'safe', strategy: 'forced' }).sequences[0];
    expect(new Set(seq).size).toBe(6);
    const byId = new Map(tracks.map(t => [t.trackId, t]));
    let clashes = 0;
    for (let i = 1; i < seq.length; i++) if (!isHarmonicStep(byId.get(seq[i - 1])!, byId.get(seq[i])!, 'safe')) clashes++;
    expect(clashes).toBe(0);
  });

  it('returns at most 3 distinct setlists in Pure mode and exactly 1 in Forced mode', () => {
    const keys = ['1A', '2A', '3A', '4A', '5A', '6A', '7A', '8A', '9A', '10A', '11A', '12A'];
    const tracks = keys.map((k, i) => track(i + 1, k, 120 + (i % 3)));
    expect(sequenceTracks(tracks, safePure).sequences.length).toBeLessThanOrEqual(3);
    expect(sequenceTracks(tracks, { ...safePure, strategy: 'forced' }).sequences).toHaveLength(1);
  });
});

describe('sortAlternatives', () => {
  it('reports what Energy boost and Every track would keep', () => {
    // 5A -> 7A -> 9A only chains with +2 jumps; 2B clashes with everything here.
    const tracks = [track(1, '5A', 124), track(2, '7A', 125), track(3, '9A', 126), track(4, '2B', 127)];
    const opts = { bpmTolerancePercent: 6, mode: 'safe' as const, strategy: 'pure' as const };
    expect(Math.max(...sequenceTracks(tracks, opts).sequences.map(s => s.length))).toBe(1);
    const alt = sortAlternatives(tracks, opts);
    expect(alt.boost).toBe(3);
    expect(alt.every.kept).toBe(4);
    expect(alt.every.clashes).toBeGreaterThanOrEqual(1);
  });

  it('skips the Energy boost offer when it is already on', () => {
    const tracks = [track(1, '5A', 124), track(2, '7A', 125)];
    expect(sortAlternatives(tracks, { bpmTolerancePercent: 6, mode: 'club', strategy: 'pure' }).boost).toBeUndefined();
  });
});

describe('calculateEnergyCurve', () => {
  it('handles empty and single-track inputs', () => {
    expect(calculateEnergyCurve([])).toEqual([]);
    expect(calculateEnergyCurve([track(1, '8A', 124)])).toEqual([50]);
  });

  it('returns a flat 50 when nothing changes', () => {
    const tracks = [track(1, '8A', 124), track(2, '8A', 124), track(3, '8A', 124)];
    expect(calculateEnergyCurve(tracks)).toEqual([50, 50, 50]);
  });

  it('normalises rising BPM to a 0-100 range', () => {
    const tracks = [track(1, '8A', 120), track(2, '8A', 125), track(3, '8A', 130)];
    expect(calculateEnergyCurve(tracks)).toEqual([0, 50, 100]);
  });

  it('adds energy for +2 and +7 key jumps', () => {
    // Same BPM throughout, so only the harmonic boosts move the curve:
    // 5A -> 7A (+2: +5), then 7A -> 2A (+7: +10). Raw: 50, 55, 65.
    const tracks = [track(1, '5A', 124), track(2, '7A', 124), track(3, '2A', 124)];
    expect(calculateEnergyCurve(tracks)).toEqual([0, (5 / 15) * 100, 100]);
  });
});
