// KeyArc benchmark on real-world track metadata. See bench/README.md.
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'vitest';
import { parseRekordboxXml } from '../src/lib/parseXml';
import { sequenceTracks, type SequencingMode } from '../src/lib/sequencer';
import { buildSet, parsePrompt, libraryGenres } from '../src/lib/setBuilder';
import { suggestNext } from '../src/lib/nextTrack';
import { tagMatchesGenre } from '../src/lib/genres';
import type { Track } from '../src/lib/types';
import { measure, sum, pct, quantile, compatible, type SeqMetrics } from './metrics';
import { shuffled, bpmSorted, camelotGreedy } from './baselines';

const DATA = join(__dirname, 'data');
const OUT = join(__dirname, 'results');
const TOL = 4; // the app's default tolerance
const BIG = 1000; // the app builds a set instead of sorting above this

type Row = { dataset: string; mode: string; method: string; playlists: number; kept: number; total: number; ms: number; m: SeqMetrics; setlists?: number };
const rows: Row[] = [];
const lines: string[] = [];
const log = (s = '') => { lines.push(s); console.log(s); };

function load(name: string) {
  const r = parseRekordboxXml(readFileSync(join(DATA, name), 'utf-8'));
  const byId = new Map(r.tracks.map(t => [t.trackId, t]));
  return { ...r, byId };
}

function fmt(r: Row) {
  const m = r.m;
  return `| ${r.method} | ${pct(r.kept, r.total).toFixed(0)}% | ${pct(m.mixable, m.transitions).toFixed(1)}% | ${pct(m.clash, m.transitions).toFixed(1)}% | ${pct(m.bpmOver, m.transitions).toFixed(1)}% | ${quantile(m.jumps, 0.5).toFixed(1)}% / ${quantile(m.jumps, 0.95).toFixed(1)}% | ${pct(m.bigDrops, m.transitions).toFixed(1)}% | ${pct(m.genreSwitch, m.transitions).toFixed(0)}% | ${m.trueKnown ? pct(m.trueClash, m.trueKnown).toFixed(1) + '%' : '-'} | ${(r.ms / Math.max(1, r.playlists)).toFixed(1)} |`;
}

function sortBench(dataset: string, lib: ReturnType<typeof load>, mode: SequencingMode, truth?: Map<number, string>, minSize = 10) {
  const methods: Record<string, { all: SeqMetrics[]; kept: number; total: number; ms: number; setlists: number }> = {};
  const add = (name: string, seq: Track[], valid: number, ms: number, setlists = 1) => {
    const e = (methods[name] ??= { all: [], kept: 0, total: 0, ms: 0, setlists: 0 });
    e.all.push(measure(seq, mode, TOL, truth));
    e.kept += seq.length; e.total += valid; e.ms += ms; e.setlists += setlists;
  };
  let n = 0;
  for (const pl of lib.playlists) {
    const ids = [...new Set(pl.trackIds)];
    if (ids.length < minSize || ids.length > BIG) continue;
    const tracks = ids.map(id => lib.byId.get(id)!).filter(Boolean);
    const valid = tracks.filter(t => t.camelotKey && t.bpm > 0);
    if (valid.length < minSize) continue;
    n++;
    add('As given (playlist order)', valid, valid.length, 0);
    add('Random order', shuffled(valid, n), valid.length, 0);
    add('Sorted by BPM only', bpmSorted(valid), valid.length, 0);
    let t0 = performance.now();
    const greedy = camelotGreedy(valid, mode);
    add('Simple key-then-BPM greedy', greedy, valid.length, performance.now() - t0);
    t0 = performance.now();
    const best = sequenceTracks(tracks, { mode, bpmTolerancePercent: TOL, strategy: 'pure' });
    const msBest = performance.now() - t0;
    const s1 = best.sequences[0].map(id => lib.byId.get(id)!);
    add('KeyArc Best matches (setlist 1)', s1, valid.length, msBest, best.sequences.length);
    t0 = performance.now();
    const every = sequenceTracks(tracks, { mode, bpmTolerancePercent: TOL, strategy: 'forced' });
    const msEvery = performance.now() - t0;
    add('KeyArc Every track', every.sequences[0].map(id => lib.byId.get(id)!).filter(t => t.camelotKey && t.bpm > 0), valid.length, msEvery);
  }
  log(`\n### ${dataset}: ${n} playlists, ${mode === 'safe' ? 'Smooth' : 'Energy boost'} mode, ${TOL}% tempo tolerance\n`);
  log('| Method | Tracks kept | Mixable moves | Key clashes | Tempo jumps > 4% | Median / 95th pct tempo move | Big tempo drops | Genre changes | Real clashes (expert keys) | ms per playlist |');
  log('|---|---|---|---|---|---|---|---|---|---|');
  for (const [name, e] of Object.entries(methods)) {
    const r: Row = { dataset, mode, method: name, playlists: n, kept: e.kept, total: e.total, ms: e.ms, m: sum(e.all), setlists: e.setlists };
    rows.push(r);
    log(fmt(r));
  }
  const b = methods['KeyArc Best matches (setlist 1)'];
  if (b) log(`\nBest matches offered ${(b.setlists / n).toFixed(1)} setlists per playlist on average.`);
}

const PROMPTS = [
  '60 min deep house warm-up into tech house',
  'peak time techno',
  '90 min progressive house into electro house',
  'trance then psytrance',
  'drum and bass',
  'hip hop into r&b',
  'latin pop into reggaeton',
  'chill warm-up 120 bpm into peak-time 128 bpm',
  'big room festival bangers',
  '2 hours house, then techno, closing with deep house',
  'dubstep',
  'disco into house',
];

function builderBench(all: Track[], mode: SequencingMode) {
  const genres = libraryGenres(all);
  log(`\n### Build me a set: ${all.length.toLocaleString('en')} track library, ${mode === 'safe' ? 'Smooth' : 'Energy boost'} mode\n`);
  log('| Prompt | Tracks | Minutes | Genre fit | Mixable moves | Key clashes | Tempo jumps > 4% | Repeated songs | ms |');
  log('|---|---|---|---|---|---|---|---|---|');
  const totals: SeqMetrics[] = [];
  let fitN = 0, fitT = 0;
  for (const p of PROMPTS) {
    const plan = parsePrompt(p, genres);
    const t0 = performance.now();
    const res = buildSet(all, plan, { mode, bpmTolerancePercent: TOL });
    const ms = performance.now() - t0;
    const byId = new Map(all.map(t => [t.trackId, t]));
    const seq = res.trackIds.map(id => byId.get(id)!);
    const m = measure(seq, mode, TOL);
    totals.push(m);
    // Genre fit: share of each phase's tracks whose Genre tag matches what that phase asked for.
    let fit = 0, asked = 0;
    for (const ph of res.phases) {
      if (ph.genres.length === 0 || ph.count <= 0) continue;
      for (let i = ph.startIndex; i < ph.startIndex + ph.count; i++) {
        asked++;
        if (ph.genres.some(g => tagMatchesGenre(seq[i].genre, g))) fit++;
      }
    }
    fitN += fit; fitT += asked;
    const names = new Set<string>();
    let dup = 0;
    for (const t of seq) { const k = `${t.artist}|${t.name}`.toLowerCase(); if (names.has(k)) dup++; names.add(k); }
    log(`| ${p} | ${seq.length} | ${Math.round(res.playedSec / 60)} / ${plan.durationMin} | ${asked ? pct(fit, asked).toFixed(0) + '%' : 'n/a'} | ${pct(m.mixable, m.transitions).toFixed(0)}% | ${pct(m.clash, m.transitions).toFixed(0)}% | ${pct(m.bpmOver, m.transitions).toFixed(0)}% | ${dup} | ${ms.toFixed(0)} |`);
  }
  const s = sum(totals);
  log(`\nAll prompts: genre fit ${pct(fitN, fitT).toFixed(0)}%, mixable ${pct(s.mixable, s.transitions).toFixed(1)}%, clashes ${pct(s.clash, s.transitions).toFixed(1)}%, tempo jumps over 4% ${pct(s.bpmOver, s.transitions).toFixed(1)}%.`);
  rows.push({ dataset: 'builder', mode, method: 'Build me a set', playlists: PROMPTS.length, kept: 0, total: 0, ms: 0, m: s });
}

function nextBench(all: Track[]) {
  const pool = shuffled(all.filter(t => t.camelotKey && t.bpm > 0), 99).slice(0, 500);
  let n = 0, got = 0, ok = 0, inTol = 0, full = 0, ms = 0;
  for (const cur of pool) {
    const t0 = performance.now();
    const s = suggestNext(cur, all, { mode: 'safe', bpmTolerancePercent: TOL });
    ms += performance.now() - t0;
    n++; got += s.length; if (s.length === 3) full++;
    for (const x of s) {
      if (compatible(cur.camelotKey, x.track.camelotKey, 'club')) ok++;
      if (Math.abs(x.bpmDeltaPct) <= TOL) inTol++;
    }
  }
  log(`\n### What do I play next? (500 random tracks, ${all.length.toLocaleString('en')} track library)\n`);
  log(`Got 3 picks for ${pct(full, n).toFixed(0)}% of tracks; picks in a fitting key ${pct(ok, got).toFixed(1)}%, within ${TOL}% tempo ${pct(inTol, got).toFixed(1)}%; ${(ms / n).toFixed(1)} ms per track.`);
}

test('benchmark', () => {
  if (!existsSync(join(DATA, 'spotify.xml'))) throw new Error('Run python3 bench/make_libraries.py first');
  const label = process.env.BENCH_LABEL ?? 'current';
  log(`# KeyArc benchmark (${label})`);
  const t0 = performance.now();
  const sp = load('spotify.xml');
  const bp = load('beatport.xml');
  log(`\nParsed spotify.xml (${sp.tracks.length} tracks) + beatport.xml (${bp.tracks.length}) in ${(performance.now() - t0).toFixed(0)} ms.`);
  const truth = new Map<number, string>(Object.entries(JSON.parse(readFileSync(join(DATA, 'beatport-truth.json'), 'utf-8'))).map(([k, v]) => [Number(k), v as string]));

  for (const mode of ['safe', 'club'] as SequencingMode[]) {
    sortBench('Spotify playlists (pop, rap, R&B, latin, rock, EDM)', sp, mode);
    sortBench('Beatport EDM playlists', bp, mode, truth);
  }

  const all = [...sp.tracks, ...bp.tracks];
  builderBench(all, 'safe');
  builderBench(bp.tracks, 'safe');
  nextBench(all);

  if (existsSync(join(DATA, 'big-60k.xml')) && !process.env.BENCH_SKIP_BIG) {
    const t1 = performance.now();
    const big = load('big-60k.xml');
    const parseMs = performance.now() - t1;
    const t2 = performance.now();
    buildSet(big.tracks, parsePrompt('2 hours house into techno'), { mode: 'safe', bpmTolerancePercent: TOL });
    const buildMs = performance.now() - t2;
    const slice = big.tracks.slice(0, 1000);
    const t3 = performance.now();
    sequenceTracks(slice, { mode: 'safe', bpmTolerancePercent: TOL, strategy: 'pure' });
    const sortMs = performance.now() - t3;
    log(`\n### Speed on a 60,000 track library\n\nParse ${(parseMs / 1000).toFixed(1)} s, 2-hour set build ${(buildMs / 1000).toFixed(2)} s, sorting a 1,000 track playlist ${(sortMs / 1000).toFixed(2)} s.`);
  }

  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, `${label}.md`), lines.join('\n') + '\n');
  writeFileSync(join(OUT, `${label}.json`), JSON.stringify(rows.map(r => ({ ...r, m: { ...r.m, jumps: undefined, p50: quantile(r.m.jumps, 0.5), p95: quantile(r.m.jumps, 0.95) } })), null, 1));
});
