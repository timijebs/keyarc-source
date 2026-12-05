// "Build me a set": turn a short text prompt into an ordered playlist from the user's own library.
//
// Runs 100% in the browser with no AI model or paid API. Two simple, auditable steps:
//
// 1. parsePrompt()  - a rule-based reader. It finds the set length ("90 min", "1h30"),
//    BPM ranges ("122-128 bpm"), genres (from the local dictionary in genres.ts plus any
//    Genre tag that exists in the library) and energy words (warm-up, build, peak, closing).
//    Words like "into", "then", "->" split the prompt into phases, e.g.
//    "90 min deep house warm-up into peak-time techno" = 2 phases of 45 min each.
//
// 2. buildSet()  - a greedy walk. It picks an opening track that fits phase 1, then
//    repeatedly scores every unused track and appends the best one, until the played
//    time reaches the requested length. The score adds up:
//      - Camelot move from the previous track (same / ±1 / relative; +2 / +7 only in Club mode)
//      - BPM jump vs the tolerance slider, and closeness to the phase's target BPM
//        (the target rises through warm-up/build/peak and falls in a closing phase)
//      - genre match with the current phase
//      - Mixed In Key style energy tag (if present) vs the phase's target energy
//      - star rating (a small bonus) and an artist-repeat penalty
//    Nothing is ever excluded outright, so a set is always produced; weak spots show up
//    in the MOVE column like any other sequence.

import type { Track } from './types';
import { getHarmonicRelationship, type SequencingMode } from './sequencer';
import { findGenres, genreById, tagMatchesGenre, genresOfTag, parentGenre } from './genres';

export type PhaseRole = 'warmup' | 'build' | 'peak' | 'closing' | 'steady';

export type SetPhase = {
  role: PhaseRole;
  /** Genre ids from genres.ts, or a lower-cased library Genre tag for genres the dictionary doesn't know. */
  genres: string[];
  bpmMin?: number;
  bpmMax?: number;
  /** Minutes asked for this phase explicitly ("30 min deep house, then ..."), if any. */
  minutes?: number;
};

export type SetPlan = {
  durationMin: number;
  /** True when the prompt didn't mention a length and the default was used. */
  defaultDuration: boolean;
  /** False when nothing in the prompt was recognised (no length, genre, BPM or energy word). */
  understood?: boolean;
  phases: SetPhase[];
};

export const DEFAULT_SET_MINUTES = 60;

// --- 1. Prompt parsing ------------------------------------------------------

// Energy words. English DJ jargon is understood in most scenes, so this stays English-first.
const ROLE_WORDS: [PhaseRole, RegExp][] = [
  ['closing', /\b(clos(e|ing|er)|cool[\s-]?down|wind(ing)?[\s-]?down|come[\s-]?down|comedown|outro|sunrise|last hour|finish(ing)? slow|end(ing)? slow)\b/i],
  ['peak', /\b(peak([\s-]?time)?|prime[\s-]?time|banger?s?|high[\s-]?energy|hard|heavy|climax|rave|full[\s-]?on|all[\s-]?out|festival|main[\s-]?room)\b/i],
  ['build', /\b(build(ing)?(\s?up)?|ramp(ing)?(\s?up)?|groov(e|y)|rolling|driving|mid[\s-]?set|journey)\b/i],
  ['warmup', /\b(warm[\s-]?up|opener|opening|early|chill(ed)?|mellow|laid[\s-]?back|low[\s-]?key|lowkey|sunset|lounge|gentle|start(ing)? slow|easy)\b/i],
];

// Splitters between phases. "to" only splits when it isn't part of a BPM range (those are removed first).
const SPLIT_RE = /\s*(?:\bbuilding (?:up )?(?:to|into)\b|\bleading (?:to|into)\b|\binto\b|\bthen\b|\bfollowed by\b|\band then\b|\bending with\b|\bfinishing with\b|\bbefore\b|->|→|=>|>|;|,|\bto\b)\s*/i;

const HOUR_WORDS = 'hours?|hrs?|h|std|stunden?|heures?|horas?|uur|ore|ora|timmar|timme|saat|godzin[ay]?|jam|giờ|час(?:а|ов)?|годин[аи]?|時間|小时|小時|시간|ชั่วโมง|घंटे|घंटा|שעות|שעה|ساعة|ساعات';
const MIN_WORDS = "minutes?|mins?|m|minuten|minutos|minuti|minuter|dakika|menit|phút|минут[аы]?|мин|хвилин[аи]?|分钟|分|분|นาที|मिनट|minut[y]?|דקות|دقيقة|دقائق";

const NUM = '(\\d+(?:[.,]\\d+)?)';
const HOUR_MIN_RE = new RegExp(`${NUM}\\s*(?:${HOUR_WORDS})\\s*(\\d{1,2})\\s*(?:${MIN_WORDS})?(?![\\p{L}])`, 'iu');
const HOUR_RE = new RegExp(`${NUM}\\s*(?:${HOUR_WORDS})(?![\\p{L}])`, 'iu');
const MIN_RE = new RegExp(`(\\d{1,3})\\s*(?:${MIN_WORDS})(?![\\p{L}])`, 'iu');
const WORD_HOURS: [RegExp, number][] = [
  [/\bhalf an hour\b/i, 0.5],
  [/\b(an|one) hour and a half\b/i, 1.5],
  [/\b(an|one) hour\b/i, 1],
  [/\btwo hours?\b/i, 2],
  [/\bthree hours?\b/i, 3],
  [/\bfour hours?\b/i, 4],
];

const BPM_RANGE_RE = /(\d{2,3}(?:\.\d+)?)\s*(?:-|–|—|to|bis|à)\s*(\d{2,3}(?:\.\d+)?)\s*(?:bpm)?/i;
const BPM_SINGLE_RE = /(?:at\s*)?(\d{2,3}(?:\.\d+)?)\s*bpm\b|\bbpm\s*(\d{2,3}(?:\.\d+)?)/i;

function toNum(s: string): number {
  return parseFloat(s.replace(',', '.'));
}

/** Pull a duration (in minutes) out of text. Returns the minutes and the text with it removed. */
function takeDuration(text: string): { minutes?: number; rest: string } {
  let m = text.match(HOUR_MIN_RE);
  if (m) return { minutes: toNum(m[1]) * 60 + parseInt(m[2], 10), rest: text.replace(m[0], ' ') };
  m = text.match(HOUR_RE);
  if (m) return { minutes: toNum(m[1]) * 60, rest: text.replace(m[0], ' ') };
  m = text.match(MIN_RE);
  if (m) return { minutes: parseInt(m[1], 10), rest: text.replace(m[0], ' ') };
  for (const [re, h] of WORD_HOURS) {
    const w = text.match(re);
    if (w) return { minutes: h * 60, rest: text.replace(w[0], ' ') };
  }
  return { rest: text };
}

function takeBpm(text: string): { min?: number; max?: number; rest: string } {
  let m = text.match(BPM_RANGE_RE);
  if (m) {
    const a = toNum(m[1]);
    const b = toNum(m[2]);
    if (a >= 60 && a <= 200 && b >= 60 && b <= 200) {
      return { min: Math.min(a, b), max: Math.max(a, b), rest: text.replace(m[0], ' ') };
    }
  }
  m = text.match(BPM_SINGLE_RE);
  if (m) {
    const v = toNum(m[1] ?? m[2]);
    if (v >= 60 && v <= 200) return { min: v - 2, max: v + 2, rest: text.replace(m[0], ' ') };
  }
  return { rest: text };
}

function roleOf(text: string): PhaseRole | null {
  for (const [role, re] of ROLE_WORDS) if (re.test(text)) return role;
  return null;
}

/**
 * Read a free-text set request.
 * @param libraryGenres distinct Genre tags in the user's library, so tags the dictionary doesn't know
 *   (e.g. "Gqom", "Baile Funk") can still be asked for by name.
 */
export function parsePrompt(prompt: string, libraryGenres: string[] = []): SetPlan {
  const text = ` ${prompt.replace(/\s+/g, ' ').trim()} `;

  // Protect BPM ranges and durations before splitting on "to" / "-".
  const bpmTokens: { min?: number; max?: number }[] = [];
  const durTokens: number[] = [];
  let work = text;
  for (;;) {
    const b = takeBpm(work);
    if (b.min === undefined) break;
    const before = work;
    work = b.rest;
    // Insert a marker where the range was, so it belongs to the right phase.
    const idx = firstDiff(before, work);
    work = work.slice(0, idx) + ` §b${bpmTokens.length}§ ` + work.slice(idx);
    bpmTokens.push({ min: b.min, max: b.max });
  }
  for (;;) {
    const d = takeDuration(work);
    if (d.minutes === undefined) break;
    const before = work;
    work = d.rest;
    const idx = firstDiff(before, work);
    work = work.slice(0, idx) + ` §d${durTokens.length}§ ` + work.slice(idx);
    durTokens.push(d.minutes);
  }

  const known = libraryGenres
    .map(g => g.trim().toLowerCase())
    .filter(g => g.length >= 3 && genresOfTag(g).length === 0);

  let segments = work.split(SPLIT_RE).map(s => s.trim()).filter(Boolean);
  if (segments.length === 0) segments = [''];

  type Raw = { genres: string[]; role: PhaseRole | null; bpmMin?: number; bpmMax?: number; minutes?: number; hasContent: boolean };
  const raw: Raw[] = [];
  for (const seg of segments) {
    const r: Raw = { genres: [], role: roleOf(seg), hasContent: false };
    const { ids, rest } = findGenres(seg);
    r.genres.push(...ids);
    for (const tag of known) {
      if (rest.includes(tag) && !r.genres.includes(tag)) r.genres.push(tag);
    }
    for (const m of seg.matchAll(/§b(\d+)§/g)) {
      const b = bpmTokens[+m[1]];
      r.bpmMin = b.min;
      r.bpmMax = b.max;
    }
    for (const m of seg.matchAll(/§d(\d+)§/g)) r.minutes = durTokens[+m[1]];
    r.hasContent = r.genres.length > 0 || r.role !== null || r.bpmMin !== undefined;
    raw.push(r);
  }

  // A duration alone in its own segment ("90 min, deep house into techno") is the total, not a phase.
  let total: number | undefined;
  const phasesRaw: Raw[] = [];
  for (const r of raw) {
    if (!r.hasContent) {
      if (r.minutes !== undefined && total === undefined) total = r.minutes;
      continue;
    }
    phasesRaw.push(r);
  }
  // With a single phase, its duration is the total.
  if (phasesRaw.length === 1 && phasesRaw[0].minutes !== undefined && total === undefined) {
    total = phasesRaw[0].minutes;
    phasesRaw[0].minutes = undefined;
  }
  // If the first phase carries the only duration and others don't, it's the total ("90 min deep house into techno").
  if (total === undefined && phasesRaw.length > 1 && phasesRaw[0].minutes !== undefined && phasesRaw.slice(1).every(p => p.minutes === undefined)) {
    total = phasesRaw[0].minutes;
    phasesRaw[0].minutes = undefined;
  }

  if (phasesRaw.length === 0) phasesRaw.push({ genres: [], role: null, hasContent: false });

  // A BPM range given once for a multi-phase prompt with no other BPM info applies to all phases.
  const withBpm = phasesRaw.filter(p => p.bpmMin !== undefined);
  if (withBpm.length === 1 && phasesRaw.length > 1 && !phasesRaw.some(p => p.genres.length > 0)) {
    for (const p of phasesRaw) { p.bpmMin = withBpm[0].bpmMin; p.bpmMax = withBpm[0].bpmMax; }
  }

  // Fill in roles that weren't stated: first = warm-up, last = peak, middle = build.
  const n = phasesRaw.length;
  const phases: SetPhase[] = phasesRaw.map((p, i) => {
    let role = p.role;
    if (!role) {
      if (n === 1) role = 'steady';
      else if (i === 0) role = 'warmup';
      else if (i === n - 1) role = phasesRaw[i - 1].role === 'peak' ? 'closing' : 'peak';
      else role = 'build';
    }
    return { role, genres: p.genres, bpmMin: p.bpmMin, bpmMax: p.bpmMax, minutes: p.minutes };
  });

  const phaseMinutes = phases.reduce((s, p) => s + (p.minutes ?? 0), 0);
  const durationMin = clamp(Math.round(total ?? (phaseMinutes > 0 && phases.every(p => p.minutes) ? phaseMinutes : DEFAULT_SET_MINUTES)), 10, 600);
  const defaultDuration = total === undefined && !(phaseMinutes > 0 && phases.every(p => p.minutes));

  const understood = total !== undefined || raw.some(r => r.hasContent || r.minutes !== undefined);

  return { durationMin, defaultDuration, understood, phases };
}

function firstDiff(a: string, b: string): number {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

// --- 2. Building the set ----------------------------------------------------

export type BuildOptions = {
  mode: SequencingMode;
  bpmTolerancePercent: number;
  /** Share of each track that actually gets played in a mix (default 0.65, i.e. ~4.5 of 7 min). */
  playedShare?: number;
  /** Any number gives a slightly different set: picks randomly among the top 3 candidates. */
  seed?: number;
};

export type BuiltPhase = SetPhase & { startIndex: number; count: number; bpmLo: number; bpmHi: number; matchedByBpm: boolean };

export type BuildResult = {
  trackIds: number[];
  /** Estimated played time in seconds, using playedShare. */
  playedSec: number;
  targetSec: number;
  phases: BuiltPhase[];
  /** True when the pool ran out before the target length was reached. */
  short: boolean;
};

// Target energy (0-1) at the start and end of each phase role.
const ROLE_ENERGY: Record<PhaseRole, [number, number]> = {
  warmup: [0.15, 0.4],
  build: [0.4, 0.7],
  peak: [0.75, 1],
  closing: [0.7, 0.3],
  steady: [0.35, 0.75],
};

const FALLBACK_TRACK_SEC = 6 * 60;
/** A genre's own BPM window wider than this ratio (top / bottom) gets narrowed to its densest part. */
const MAX_GENRE_SPREAD = 1.25;

export function playedSeconds(t: Track, share = 0.65): number {
  const full = t.durationSec && t.durationSec > 0 ? t.durationSec : FALLBACK_TRACK_SEC;
  return clamp(full * share, 90, 8 * 60);
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const i = clamp(Math.round((sorted.length - 1) * p), 0, sorted.length - 1);
  return sorted[i];
}

/** The BPM window of the given width that holds the most tracks (bpms must be sorted). */
export function densestWindow(bpms: number[], width: number): [number, number] {
  let best = 0;
  let bestLo = bpms[0];
  let j = 0;
  for (let i = 0; i < bpms.length; i++) {
    while (bpms[j] < bpms[i] - width) j++;
    if (i - j + 1 > best) { best = i - j + 1; bestLo = bpms[j]; }
  }
  return [bestLo, bestLo + width];
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Camelot move score: smooth moves score high; boosts only reward in Club mode. */
export function harmonicScore(prevKey: string | null, nextKey: string | null, mode: SequencingMode): number {
  const rel = getHarmonicRelationship(prevKey, nextKey);
  switch (rel) {
    case 'ADJACENT': return 10;
    case 'SAME': return 9;
    case 'RELATIVE': return 8;
    case 'PLUS_2': return mode === 'club' ? 7 : -12;
    case 'PLUS_7': return mode === 'club' ? 5 : -15;
    case 'INCOMPATIBLE': return -30;
    default: return -10;
  }
}

export function buildSet(tracks: Track[], plan: SetPlan, options: BuildOptions): BuildResult {
  const share = options.playedShare ?? 0.65;
  const tol = Math.max(1, options.bpmTolerancePercent || 0);
  const targetSec = plan.durationMin * 60;
  const pool = tracks.filter(t => t.camelotKey && t.bpm > 0);
  const empty: BuildResult = { trackIds: [], playedSec: 0, targetSec, phases: [], short: true };
  if (pool.length === 0) return empty;

  const rand = options.seed !== undefined ? mulberry32(options.seed) : null;
  const allBpms = pool.map(t => t.bpm).sort((a, b) => a - b);

  // Resolve each phase's BPM window and time budget.
  const explicitMin = plan.phases.reduce((s, p) => s + (p.minutes ?? 0), 0);
  const unsized = plan.phases.filter(p => !p.minutes).length;
  const leftover = Math.max(0, plan.durationMin - explicitMin);
  // Too few tracks tagged with a sub-genre? Use its parent genre ("Peak Time Techno" -> "Techno").
  const MIN_GENRE_TRACKS = 5;
  const genreCount = (g: string) => pool.reduce((n, t) => n + (tagMatchesGenre(t.genre, g) ? 1 : 0), 0);
  const broaden = (genres: string[]) => [...new Set(genres.map(g => {
    const parent = parentGenre(g);
    return parent && genreCount(g) < MIN_GENRE_TRACKS && genreCount(parent) >= MIN_GENRE_TRACKS ? parent : g;
  }))];

  const phases = plan.phases.map(p0 => {
    const p = p0.genres.length > 0 ? { ...p0, genres: broaden(p0.genres) } : p0;
    let lo: number;
    let hi: number;
    let matchedByBpm = false;
    if (p.bpmMin !== undefined && p.bpmMax !== undefined) {
      lo = p.bpmMin; hi = p.bpmMax;
    } else if (p.genres.length > 0) {
      // Prefer the BPMs the user's own tracks in this genre actually have.
      const bpms = pool.filter(t => p.genres.some(g => tagMatchesGenre(t.genre, g))).map(t => t.bpm).sort((a, b) => a - b);
      if (bpms.length >= 5) {
        lo = percentile(bpms, 0.1); hi = percentile(bpms, 0.9);
        // A genre analysed at both half and full tempo (drum & bass at 87 and 174, dubstep at
        // 70 and 140) or with stray tags would stretch the window across other genres' tempos,
        // and the set wanders through hip-hop and rock on its way up. Keep to where most sit.
        if (hi > lo * MAX_GENRE_SPREAD) [lo, hi] = densestWindow(bpms, Math.max(6, percentile(bpms, 0.5) * 0.12));
      } else {
        const ranges = p.genres.map(g => genreById(g)?.bpm).filter(Boolean) as [number, number][];
        if (ranges.length > 0) {
          lo = Math.min(...ranges.map(r => r[0])); hi = Math.max(...ranges.map(r => r[1]));
        } else {
          lo = percentile(allBpms, 0.2); hi = percentile(allBpms, 0.8);
        }
        matchedByBpm = true;
      }
    } else {
      // No genre asked for: stay around the tempo most of the library sits at.
      [lo, hi] = densestWindow(allBpms, 8);
    }
    if (hi - lo < 2) { lo -= 1; hi += 1; }
    const minutes = p.minutes ?? (unsized > 0 ? leftover / unsized : 0);
    return { ...p, bpmLo: lo, bpmHi: hi, matchedByBpm, sec: Math.max(60, minutes * 60) };
  });
  const totalPhaseSec = phases.reduce((s, p) => s + p.sec, 0);
  // Scale phases so they sum to the target.
  for (const p of phases) p.sec = (p.sec / totalPhaseSec) * targetSec;

  function phaseAt(elapsed: number): { idx: number; q: number } {
    let acc = 0;
    for (let i = 0; i < phases.length; i++) {
      if (elapsed < acc + phases[i].sec || i === phases.length - 1) {
        return { idx: i, q: clamp((elapsed - acc) / phases[i].sec, 0, 1) };
      }
      acc += phases[i].sec;
    }
    return { idx: phases.length - 1, q: 1 };
  }

  function targets(idx: number, q: number) {
    const ph = phases[idx];
    const [e0, e1] = ROLE_ENERGY[ph.role];
    const energy = e0 + (e1 - e0) * q;
    // BPM follows the energy shape inside the phase window.
    const pos = ph.role === 'closing' ? 1 - q : ph.role === 'peak' ? 0.4 + 0.6 * q : ph.role === 'steady' ? 0.2 + 0.6 * q : q;
    return { energy, bpm: ph.bpmLo + (ph.bpmHi - ph.bpmLo) * pos };
  }

  // Precompute genre fit per phase: 1 = tagged with a wanted genre, 0.5 = untagged but inside the BPM window
  // (or the phase asked for no genre), 0 = tagged with something else.
  const fit: Map<number, number>[] = phases.map(ph => {
    const m = new Map<number, number>();
    for (const t of pool) {
      let f: number;
      if (ph.genres.length === 0) f = 1;
      else if (ph.genres.some(g => tagMatchesGenre(t.genre, g))) f = 1;
      else if (!t.genre) f = t.bpm >= ph.bpmLo * 0.97 && t.bpm <= ph.bpmHi * 1.03 ? 0.5 : 0;
      else f = 0;
      m.set(t.trackId, f);
    }
    return m;
  });

  function score(t: Track, prev: Track | null, recent: Track[], idx: number, q: number): number {
    const { energy, bpm } = targets(idx, q);
    const ph = phases[idx];
    let s = 0;

    const f = fit[idx].get(t.trackId) ?? 0;
    s += f === 1 ? 14 : f === 0.5 ? 5 : -14;

    s -= (Math.abs(t.bpm - bpm) / bpm) * 100 * 1.6;

    if (t.energyTag) s -= Math.abs(t.energyTag / 10 - energy) * 12;
    s += (t.rating ?? 0) * 0.8;

    if (prev) {
      s += harmonicScore(prev.camelotKey, t.camelotKey, options.mode);
      const pct = (Math.abs(t.bpm - prev.bpm) / prev.bpm) * 100;
      s -= pct <= tol ? pct * 0.6 : 10 + (pct - tol) * 6;
      const rising = ph.role !== 'closing';
      if (rising && t.bpm < prev.bpm - 0.5) s -= 3;
      if (!rising && t.bpm > prev.bpm + 0.5) s -= 3;
      // Don't sit on one key forever
      if (recent.length >= 3 && recent.slice(-3).every(r => r.camelotKey === t.camelotKey)) s -= 4;
    }
    if (t.artist && recent.some(r => r.artist && r.artist === t.artist)) s -= 7;
    return s;
  }

  const used = new Set<number>();
  const chosen: Track[] = [];
  const phaseIdxOf: number[] = [];
  let elapsed = 0;

  while (elapsed < targetSec && used.size < pool.length) {
    const { idx, q } = phaseAt(elapsed);
    const prev = chosen.length > 0 ? chosen[chosen.length - 1] : null;
    const recent = chosen.slice(-4);
    // Keep the top 3 for optional variety
    const top: { t: Track; s: number }[] = [];
    for (const t of pool) {
      if (used.has(t.trackId)) continue;
      const s = score(t, prev, recent, idx, q);
      if (top.length < 3 || s > top[top.length - 1].s) {
        top.push({ t, s });
        top.sort((a, b) => b.s - a.s);
        if (top.length > 3) top.pop();
      }
    }
    if (top.length === 0) break;
    let pick = top[0];
    if (rand && top.length > 1) {
      // Only vary among near-equal options so quality doesn't drop
      const close = top.filter(c => c.s >= top[0].s - 6);
      pick = close[Math.floor(rand() * close.length)];
    }
    const played = playedSeconds(pick.t, share);
    // Stop if adding this track overshoots more than it undershoots
    if (chosen.length > 0 && elapsed + played - targetSec > targetSec - elapsed) break;
    chosen.push(pick.t);
    phaseIdxOf.push(idx);
    used.add(pick.t.trackId);
    elapsed += played;
  }

  const builtPhases: BuiltPhase[] = phases.map((p, i) => {
    const first = phaseIdxOf.indexOf(i);
    const count = phaseIdxOf.filter(x => x === i).length;
    return {
      role: p.role, genres: p.genres, bpmMin: p.bpmMin, bpmMax: p.bpmMax, minutes: p.minutes,
      startIndex: first, count, bpmLo: p.bpmLo, bpmHi: p.bpmHi, matchedByBpm: p.matchedByBpm,
    };
  });

  return {
    trackIds: chosen.map(t => t.trackId),
    playedSec: Math.round(elapsed),
    targetSec,
    phases: builtPhases,
    // Only "shorter than asked" when a length was actually asked for: with no length typed,
    // a set from a small playlist is simply as long as that playlist allows (up to the default).
    short: !plan.defaultDuration && elapsed < targetSec * 0.9,
  };
}

/** Distinct, non-empty Genre tags in a track list (for parsePrompt's libraryGenres). */
export function libraryGenres(tracks: Track[]): string[] {
  const s = new Set<string>();
  for (const t of tracks) if (t.genre) s.add(t.genre);
  return [...s];
}
