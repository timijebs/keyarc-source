import { describe, expect, it } from 'vitest';
import type { Track } from './types';
import { suggestPrompts, spokenLength } from './promptSuggestions';
import { parsePrompt, libraryGenres } from './setBuilder';

let nextId = 1;
const KEYS = ['8A', '9A', '9B', '10A', '7A', '8B'];
function tr(bpm: number, genre = '', durationSec = 360): Track {
  const id = nextId++;
  const key = KEYS[id % KEYS.length];
  return { trackId: id, name: `T${id}`, artist: `A${id}`, bpm, tonalityRaw: key, camelotKey: key, genre, durationSec };
}
const many = (n: number, bpm: (i: number) => number, genre: string) => Array.from({ length: n }, (_, i) => tr(bpm(i), genre));

describe('suggestPrompts', () => {
  it('builds ideas from the genres and BPMs that are actually there', () => {
    const tracks = [
      ...many(30, i => 124 + (i % 4), 'Tech House'),
      ...many(12, i => 118 + (i % 3), 'Deep House'),
    ];
    const ideas = suggestPrompts(tracks, libraryGenres(tracks));
    expect(ideas.length).toBe(3);
    expect(ideas[0]).toMatch(/^(1 hour|90 min|2 hours) tech house 12\d-1\d\d bpm$/);
    expect(ideas[1]).toMatch(/deep house warm-up into tech house$/);
    for (const idea of ideas) {
      expect(idea).not.toMatch(/techno|disco|amapiano/);
      const plan = parsePrompt(idea, libraryGenres(tracks));
      for (const p of plan.phases) for (const g of p.genres) expect(['tech-house', 'deep-house']).toContain(g);
    }
  });

  it('sizes the set to the music in the playlist', () => {
    const tracks = many(10, () => 126, 'Techno'); // 10 x 6 min, about 39 min played
    const ideas = suggestPrompts(tracks, libraryGenres(tracks));
    expect(ideas.length).toBeGreaterThan(0);
    for (const idea of ideas) {
      expect(parsePrompt(idea).durationMin).toBeLessThanOrEqual(30);
    }
  });

  it("sizes each idea by the genre's own tracks, not the whole selection", () => {
    // 20 house tracks (~78 min played) inside a much bigger, mixed selection (~195 min)
    const tracks = [
      ...many(20, i => 122 + (i % 3), 'House'),
      ...many(15, i => 130 + (i % 3), 'Techno'),
      ...many(15, i => 138 + (i % 3), 'Trance'),
    ];
    const ideas = suggestPrompts(tracks, libraryGenres(tracks));
    expect(ideas[0]).toMatch(/^1 hour house 12\d-12\d bpm$/);
    for (const idea of ideas) {
      if (/house/.test(idea) && !/into/.test(idea)) expect(parsePrompt(idea).durationMin).toBeLessThanOrEqual(60);
    }
  });

  it('drops the BPM range when too few of the genre sit in it', () => {
    // 12 deep house tracks spread from 110 to 132: no 4-BPM window holds a 45-minute set
    const tracks = [...many(12, i => 110 + i * 2, 'Deep House'), ...many(8, i => 126 + (i % 2), 'Techno')];
    const ideas = suggestPrompts(tracks, libraryGenres(tracks));
    expect(ideas[0]).toMatch(/^\d+ min deep house$/);
  });

  it('falls back to BPM ideas when nothing is tagged', () => {
    const tracks = many(40, i => 118 + i * 0.4, '');
    const ideas = suggestPrompts(tracks, []);
    expect(ideas.length).toBeGreaterThan(0);
    expect(ideas.some(i => /warm-up \d+-\d+ bpm into peak \d+-\d+ bpm/.test(i))).toBe(true);
    for (const idea of ideas) expect(parsePrompt(idea).phases.every(p => p.genres.length === 0)).toBe(true);
  });

  it('uses library-only genre tags by name', () => {
    const tracks = [...many(20, i => 120 + (i % 3), 'Gqom'), ...many(20, i => 112 + (i % 3), 'Amapiano')];
    const ideas = suggestPrompts(tracks, libraryGenres(tracks));
    expect(ideas.join(' | ')).toMatch(/gqom/);
    expect(ideas.join(' | ')).toMatch(/amapiano warm-up into gqom/);
  });

  it('only pairs genres whose BPMs are close enough to mix between', () => {
    const tracks = [
      ...many(30, i => 121 + (i % 4), 'Afro House'),
      ...many(20, i => 172 + (i % 4), 'Drum & Bass'),
    ];
    const ideas = suggestPrompts(tracks, libraryGenres(tracks));
    expect(ideas.length).toBeGreaterThan(0);
    for (const idea of ideas) expect(idea).not.toMatch(/into drum & bass|drum & bass warm-up into/);
    expect(ideas.some(i => /afro house warm-up into peak$/.test(i))).toBe(true);
  });

  it('gives nothing for a tiny or keyless selection', () => {
    expect(suggestPrompts([tr(124, 'House'), tr(125, 'House')], ['House'])).toEqual([]);
    const keyless = many(20, () => 124, 'House').map(t => ({ ...t, camelotKey: null }));
    expect(suggestPrompts(keyless, ['House'])).toEqual([]);
  });

  it('writes set lengths the prompt reader understands', () => {
    for (const m of [20, 30, 45, 60, 90, 120]) expect(parsePrompt(`${spokenLength(m)} house`).durationMin).toBe(m);
  });
});
