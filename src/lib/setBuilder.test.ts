import { describe, expect, it } from 'vitest';
import type { Track } from './types';
import { parsePrompt, buildSet, densestWindow, playedSeconds } from './setBuilder';
import { suggestNext } from './nextTrack';
import { findGenres, tagMatchesGenre } from './genres';
import { parseEnergyTag } from './trackMeta';
import { getHarmonicRelationship } from './sequencer';

let nextId = 1;
function tr(key: string | null, bpm: number, genre = '', extra: Partial<Track> = {}): Track {
  const id = nextId++;
  return { trackId: id, name: `T${id}`, artist: `A${id}`, bpm, tonalityRaw: key ?? '', camelotKey: key, genre, durationSec: 360, ...extra };
}

describe('parsePrompt', () => {
  it('says when nothing in the prompt was recognised', () => {
    expect(parsePrompt('asdf').understood).toBe(false);
    expect(parsePrompt('hello there').understood).toBe(false);
    expect(parsePrompt('something chill').understood).toBe(true);
    expect(parsePrompt('90 min').understood).toBe(true);
    expect(parsePrompt('124-128 bpm').understood).toBe(true);
    expect(parsePrompt('deep house').understood).toBe(true);
    expect(parsePrompt('gqom', ['Gqom']).understood).toBe(true);
  });

  it('reads the headline example', () => {
    const p = parsePrompt('90 min, deep house warm-up into peak-time techno');
    expect(p.durationMin).toBe(90);
    expect(p.defaultDuration).toBe(false);
    expect(p.phases).toHaveLength(2);
    expect(p.phases[0]).toMatchObject({ role: 'warmup', genres: ['deep-house'] });
    expect(p.phases[1]).toMatchObject({ role: 'peak', genres: ['peak-techno'] });
  });

  it('treats a leading duration as the total even without a comma', () => {
    const p = parsePrompt('90 min deep house warm-up into peak-time techno');
    expect(p.durationMin).toBe(90);
    expect(p.phases.map(x => x.minutes)).toEqual([undefined, undefined]);
  });

  it('understands hour formats', () => {
    expect(parsePrompt('2 hours of techno').durationMin).toBe(120);
    expect(parsePrompt('1h30 house').durationMin).toBe(90);
    expect(parsePrompt('1.5h house').durationMin).toBe(90);
    expect(parsePrompt('an hour of disco').durationMin).toBe(60);
    expect(parsePrompt('2 Stunden Techno').durationMin).toBe(120);
  });

  it('defaults to 60 minutes and a steady arc', () => {
    const p = parsePrompt('tech house');
    expect(p.durationMin).toBe(60);
    expect(p.defaultDuration).toBe(true);
    expect(p.phases).toEqual([expect.objectContaining({ role: 'steady', genres: ['tech-house'] })]);
  });

  it('keeps BPM ranges out of the phase splitter', () => {
    const p = parsePrompt('1 hour tech house 124 to 128 bpm');
    expect(p.phases).toHaveLength(1);
    expect(p.phases[0]).toMatchObject({ genres: ['tech-house'], bpmMin: 124, bpmMax: 128 });
    expect(p.durationMin).toBe(60);
  });

  it('gives per-phase minutes when stated', () => {
    const p = parsePrompt('30 min disco, then 60 min house');
    expect(p.durationMin).toBe(90);
    expect(p.phases.map(x => x.minutes)).toEqual([30, 60]);
    expect(p.phases.map(x => x.role)).toEqual(['warmup', 'peak']);
  });

  it('assigns warm-up / build / peak to unlabeled phases and spots closing', () => {
    expect(parsePrompt('disco -> house -> techno').phases.map(p => p.role)).toEqual(['warmup', 'build', 'peak']);
    expect(parsePrompt('house then techno peak then closing with deep house').phases.map(p => p.role)).toEqual(['warmup', 'peak', 'closing']);
  });

  it('accepts genres that only exist as library tags', () => {
    const p = parsePrompt('45 min gqom', ['Gqom', 'Techno']);
    expect(p.phases[0].genres).toEqual(['gqom']);
  });
});

describe('genres', () => {
  it('prefers the longest alias', () => {
    expect(findGenres('deep house into techno').ids).toEqual(['deep-house', 'techno']);
    expect(findGenres('melodic house & techno').ids).toEqual(['melodic']);
  });
  it('lets broad genres accept sub-genres', () => {
    expect(tagMatchesGenre('Techno (Peak Time / Driving)', 'techno')).toBe(true);
    expect(tagMatchesGenre('Deep House', 'house')).toBe(true);
    expect(tagMatchesGenre('Deep House', 'techno')).toBe(false);
  });
});

describe('helpers', () => {
  it('parses Mixed In Key style energy tags', () => {
    expect(parseEnergyTag('8A - Energy 7')).toBe(7);
    expect(parseEnergyTag('E10 big tune')).toBe(10);
    expect(parseEnergyTag('nice vocal')).toBeNull();
  });
  it('finds the densest BPM window', () => {
    expect(densestWindow([90, 122, 123, 124, 125, 170], 8)).toEqual([122, 130]);
  });
  it('estimates played time from track length', () => {
    expect(playedSeconds(tr('8A', 120))).toBeCloseTo(360 * 0.65);
    expect(playedSeconds(tr('8A', 120, '', { durationSec: 0 }))).toBeCloseTo(360 * 0.65);
  });
});

function library(): Track[] {
  const lib: Track[] = [];
  const keys = ['8A', '9A', '10A', '8B', '9B', '7A', '11A', '6A'];
  for (let i = 0; i < 40; i++) lib.push(tr(keys[i % keys.length], 118 + (i % 7) * 0.8, 'Deep House'));
  for (let i = 0; i < 40; i++) lib.push(tr(keys[(i + 3) % keys.length], 128 + (i % 9), 'Techno (Peak Time / Driving)'));
  for (let i = 0; i < 10; i++) lib.push(tr(keys[i % keys.length], 90, 'Hip-Hop'));
  lib.push(tr(null, 125, 'Techno'));
  return lib;
}

describe('buildSet', () => {
  it('stays in a genre tagged at both half and full tempo (drum & bass at 87 and 174)', () => {
    // The BPMs of the 85 analysed Drum & Bass tracks in the public GiantSteps/Beatport set:
    // mostly half tempo (85-90), some full tempo (165-175) and a few odd ones in between.
    const dnbBpms = [80, 80, 84, ...Array(6).fill(85), ...Array(15).fill(86), ...Array(13).fill(87), ...Array(7).fill(88),
      89, 89, 89, 89, 90, 90, 90, 90, 90, 92, 100, 111, 115, 116, 116, 116, 116, 116, 116, 117, 117, 117, 117, 117, 117,
      119, 119, 150, 160, 165, 169, 169, ...Array(10).fill(175)];
    const keys = ['8A', '9A', '8B', '9B', '10A', '7A'];
    const dnb = dnbBpms.map((bpm, i) => tr(keys[i % 6], bpm, 'Drum & Bass'));
    // Plenty of other music at the tempos in between
    const other = Array.from({ length: 300 }, (_, i) => tr(keys[i % 6], 95 + (i % 60), i % 2 ? 'Hip Hop' : 'Album Rock'));
    const lib = [...dnb, ...other];
    const res = buildSet(lib, parsePrompt('drum and bass'), { mode: 'safe', bpmTolerancePercent: 4 });
    const byId = new Map(lib.map(t => [t.trackId, t]));
    expect(res.trackIds.length).toBeGreaterThan(5);
    for (const id of res.trackIds) expect(byId.get(id)!.genre).toBe('Drum & Bass');
  });

  it('builds a set that fills the time and moves from deep house to techno', () => {
    const lib = library();
    const plan = parsePrompt('90 min deep house warm-up into peak-time techno');
    const res = buildSet(lib, plan, { mode: 'safe', bpmTolerancePercent: 5 });
    const byId = new Map(lib.map(t => [t.trackId, t]));
    const tracks = res.trackIds.map(id => byId.get(id)!);

    expect(res.short).toBe(false);
    expect(Math.abs(res.playedSec - res.targetSec)).toBeLessThanOrEqual(240);
    expect(new Set(res.trackIds).size).toBe(res.trackIds.length);
    expect(tracks.every(t => t.camelotKey)).toBe(true);
    expect(tracks[0].genre).toBe('Deep House');
    expect(tracks[tracks.length - 1].genre).toMatch(/Techno/);
    expect(tracks.some(t => t.genre === 'Hip-Hop')).toBe(false);
    // Only references tracks that exist
    expect(res.trackIds.every(id => byId.has(id))).toBe(true);
  });

  it('keeps transitions harmonic in Safe mode when the library allows it', () => {
    const lib = library();
    const res = buildSet(lib, parsePrompt('1 hour deep house'), { mode: 'safe', bpmTolerancePercent: 6 });
    const byId = new Map(lib.map(t => [t.trackId, t]));
    let clashes = 0;
    for (let i = 1; i < res.trackIds.length; i++) {
      const rel = getHarmonicRelationship(byId.get(res.trackIds[i - 1])!.camelotKey, byId.get(res.trackIds[i])!.camelotKey);
      if (!(rel === 'SAME' || rel === 'ADJACENT' || rel === 'RELATIVE')) clashes++;
    }
    expect(clashes).toBe(0);
  });

  it('flags a short set when the pool runs out', () => {
    const lib = [tr('8A', 120), tr('9A', 121)];
    const res = buildSet(lib, parsePrompt('2 hours'), { mode: 'safe', bpmTolerancePercent: 5 });
    expect(res.trackIds).toHaveLength(2);
    expect(res.short).toBe(true);
  });

  it("doesn't call a set short when no length was typed", () => {
    const lib = [tr('8A', 120), tr('9A', 121)];
    const res = buildSet(lib, parsePrompt('house'), { mode: 'safe', bpmTolerancePercent: 5 });
    expect(res.trackIds.length).toBeGreaterThan(0);
    expect(res.short).toBe(false);
  });

  it('is deterministic without a seed and varies with one', () => {
    const lib = library();
    const plan = parsePrompt('90 min deep house into techno');
    const a = buildSet(lib, plan, { mode: 'club', bpmTolerancePercent: 5 });
    const b = buildSet(lib, plan, { mode: 'club', bpmTolerancePercent: 5 });
    expect(a.trackIds).toEqual(b.trackIds);
    const seeded = [1, 2, 3, 4, 5].map(seed => buildSet(lib, plan, { mode: 'club', bpmTolerancePercent: 5, seed }).trackIds.join());
    expect(new Set(seeded).size).toBeGreaterThan(1);
  });

  it('falls back to the parent genre when a sub-genre is missing from the tags', () => {
    // Library tagged plain "Techno" (no "Peak Time Techno"), plus UK Garage at overlapping BPMs
    const keys = ['8A', '9A', '10A', '9B', '8B', '7A'];
    const lib: Track[] = [];
    for (let i = 0; i < 24; i++) lib.push(tr(keys[i % 6], 118 + (i % 6), 'Deep House'));
    for (let i = 0; i < 24; i++) lib.push(tr(keys[i % 6], 130 + (i % 8), 'Techno'));
    for (let i = 0; i < 24; i++) lib.push(tr(keys[i % 6], 130 + (i % 6), 'UK Garage'));
    const res = buildSet(lib, parsePrompt('90 min deep house warm-up into peak-time techno'), { mode: 'safe', bpmTolerancePercent: 5 });
    const byId = new Map(lib.map(t => [t.trackId, t]));
    const genres = res.trackIds.map(id => byId.get(id)!.genre);
    expect(genres).toContain('Techno');
    expect(genres).not.toContain('UK Garage');
    expect(res.phases.every(p => !p.matchedByBpm)).toBe(true);
  });

  it('returns nothing for a library without keys', () => {
    expect(buildSet([tr(null, 120)], parsePrompt('1 hour'), { mode: 'safe', bpmTolerancePercent: 5 }).trackIds).toEqual([]);
  });
});

describe('suggestNext', () => {
  it('returns three different kinds of follow-up', () => {
    const cur = tr('8A', 124, 'Tech House');
    const lib = [
      cur,
      tr('8A', 124.5, 'Tech House'),   // smooth
      tr('10A', 126, 'Tech House'),    // lift (+2)
      tr('8B', 124, 'Tech House'),     // switch (relative)
      tr('3B', 124, 'Tech House'),     // clash: never suggested
      tr('9A', 150, 'Tech House'),     // BPM too far
    ];
    const s = suggestNext(cur, lib, { mode: 'club', bpmTolerancePercent: 4 });
    expect(s.map(x => x.kind)).toEqual(['smooth', 'lift', 'switch']);
    expect(s.map(x => x.track.trackId)).toEqual([lib[1].trackId, lib[2].trackId, lib[3].trackId]);
    expect(s[1].relationship).toBe('PLUS_2');
  });

  it('skips excluded tracks, duplicates and the current track', () => {
    const cur = tr('8A', 124);
    const dup = { ...tr('8A', 124), name: cur.name, artist: cur.artist };
    const other = tr('9A', 124.5);
    const s = suggestNext(cur, [cur, dup, other], { mode: 'safe', bpmTolerancePercent: 4, exclude: new Set() });
    expect(s.map(x => x.track.trackId)).toEqual([other.trackId]);
    expect(suggestNext(cur, [cur, other], { mode: 'safe', bpmTolerancePercent: 4, exclude: new Set([other.trackId]) })).toEqual([]);
  });

  it('returns nothing for a track without a key', () => {
    expect(suggestNext(tr(null, 120), [tr('8A', 120)], { mode: 'safe', bpmTolerancePercent: 4 })).toEqual([]);
  });
});
