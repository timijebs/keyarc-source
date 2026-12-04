<script lang="ts">
  // "What do I play next?" side panel. Pick a track (search, or the ›› button on a table row)
  // and get three follow-ups from the library, each with a one-line reason.
  import { t, type Translate } from '../i18n';
  import Tooltip from './Tooltip.svelte';
  import type { Track } from '../types';
  import type { SequencingMode } from '../sequencer';
  import { suggestNext, type Suggestion } from '../nextTrack';

  export let library: Track[] = [];
  export let trackById: Map<number, Track>;
  export let currentId: number | null = null;
  /** Ids already in the current set: never suggested again. */
  export let setIds: number[] = [];
  export let mode: SequencingMode = 'safe';
  export let tolerance = 4;
  export let onClose: () => void;
  /** Add `id` to the set right after `afterId` (or start a set). */
  export let onAdd: (afterId: number, id: number) => void;
  /** Leave room for the export bar at the bottom of the main area. */
  export let reserveFooter = false;

  let query = '';
  let history: number[] = [];
  let searchEl: HTMLInputElement;

  $: current = currentId !== null ? trackById.get(currentId) ?? null : null;
  $: exclude = new Set(setIds);
  $: suggestions = current ? suggestNext(current, library, { mode, bpmTolerancePercent: Number(tolerance) || 0, exclude }) : [];

  // Simple search over title / artist; first 8 hits
  $: results = (() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const out: Track[] = [];
    for (const tr of library) {
      if (tr.name.toLowerCase().includes(q) || tr.artist.toLowerCase().includes(q)) {
        out.push(tr);
        if (out.length >= 8) break;
      }
    }
    return out;
  })();

  function focusTrack(id: number, remember = true) {
    if (remember && currentId !== null && currentId !== id) history = [...history, currentId];
    currentId = id;
    query = '';
  }

  function back() {
    const prev = history[history.length - 1];
    if (prev === undefined) return;
    history = history.slice(0, -1);
    currentId = prev;
  }

  function add(s: Suggestion) {
    if (currentId === null) return;
    onAdd(currentId, s.track.trackId);
    focusTrack(s.track.trackId);
  }

  function color(key: string | null) {
    return key ? `var(--color-camelot-${parseInt(key, 10)})` : 'var(--color-ink-500)';
  }

  // Takes the translator as an argument so the text re-renders when the language changes
  function reason(tr: Translate, s: Suggestion): string {
    const parts: string[] = [];
    if (s.relationship) {
      parts.push(tr('move.' + s.relationship) + (s.relationship === 'ADJACENT' ? ` (${s.step > 0 ? '+1' : '-1'})` : ''));
    }
    parts.push(Math.abs(s.bpmDeltaPct) < 0.1 ? tr('next.sameBpm') : `${s.bpmDeltaPct > 0 ? '+' : ''}${s.bpmDeltaPct.toFixed(1)}% BPM`);
    if (s.sameGenre) parts.push(tr('next.sameGenre'));
    else if (s.genreChange && s.track.genre) parts.push(tr('next.intoGenre', { genre: s.track.genre }));
    return parts.join(' · ');
  }

  const KIND_CLASS: Record<Suggestion['kind'], string> = {
    smooth: 'text-sky-300',
    lift: 'text-brand-accent-hover',
    switch: 'text-amber-200',
    closest: 'text-ink-800',
  };

  export function focusSearch() {
    searchEl?.focus();
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') onClose();
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<aside class="absolute top-0 end-0 {reserveFooter ? 'bottom-16' : 'bottom-0'} w-[360px] max-w-full bg-ink-50 border-s border-ink-300 shadow-[-16px_0_32px_rgba(0,0,0,0.45)] z-30 flex flex-col" aria-label={$t('next.title')} on:keydown={onKey}>
  <div class="h-12 flex items-center justify-between px-4 border-b border-ink-200 flex-shrink-0">
    <div class="flex items-center gap-2">
      <span class="text-[14px] font-semibold text-white">{$t('next.title')}</span>
      <Tooltip text={$t('next.help')} position="bottom" />
    </div>
    <button class="text-ink-600 hover:text-white transition-colors p-1" aria-label={$t('common.close')} on:click={onClose}>
      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
    </button>
  </div>

  <div class="p-4 flex flex-col gap-4 overflow-y-auto hw-scrollbar flex-1">
    <!-- Search -->
    <div class="relative">
      <input bind:this={searchEl} bind:value={query} type="search" dir="auto" class="hw-input w-full h-9 py-0 text-[12px]"
        placeholder={$t('next.search')} aria-label={$t('next.search')}
        on:keydown={(e) => { if (e.key === 'Enter' && results[0]) focusTrack(results[0].trackId); }} />
      {#if results.length > 0}
        <div class="absolute top-10 inset-x-0 z-10 bg-ink-100 border border-ink-300 rounded-lg shadow-[0_16px_32px_rgba(0,0,0,0.5)] max-h-72 overflow-y-auto hw-scrollbar">
          {#each results as r}
            <button class="w-full text-start px-3 py-2 hover:bg-ink-200 flex items-center gap-2 border-b border-ink-150" on:click={() => focusTrack(r.trackId)}>
              <span class="font-display font-black text-[10px] min-w-[28px] text-center" style="color:{color(r.camelotKey)}">{r.camelotKey ?? '--'}</span>
              <span class="flex-1 min-w-0">
                <span class="block text-[12px] text-white font-bold truncate">{r.name}</span>
                <span class="block text-[11px] text-ink-700 truncate">{r.artist}</span>
              </span>
              <span class="font-mono text-[11px] text-ink-900 tabular-nums">{r.bpm > 0 ? r.bpm.toFixed(1) : '--'}</span>
            </button>
          {/each}
        </div>
      {/if}
    </div>

    {#if !current}
      <p class="text-[12px] text-ink-700 leading-relaxed">{$t('next.pick')}</p>
    {:else}
      <!-- Now playing -->
      <div class="border border-ink-300 bg-ink-100 rounded-lg p-3">
        <div class="flex items-center justify-between mb-1.5">
          <span class="eyebrow text-[10px]">{$t('next.now')}</span>
          {#if history.length > 0}
            <button class="text-[12px] font-semibold text-ink-700 hover:text-white" on:click={back}>← {$t('next.back')}</button>
          {/if}
        </div>
        <div class="flex items-center gap-3">
          <span class="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md font-display font-black text-[11px] min-w-[34px] border" style="color:{color(current.camelotKey)}; border-color:{color(current.camelotKey)}">{current.camelotKey ?? '--'}</span>
          <div class="flex-1 min-w-0">
            <div class="text-[13px] text-white font-bold truncate" title={current.name}>{current.name}</div>
            <div class="text-[11px] text-ink-800 truncate">{current.artist}{current.genre ? ` · ${current.genre}` : ''}</div>
          </div>
          <span class="font-mono text-[12px] font-black text-ink-900 tabular-nums">{current.bpm > 0 ? current.bpm.toFixed(1) : '--'}</span>
        </div>
      </div>

      {#if !current.camelotKey || current.bpm <= 0}
        <p class="text-[12px] text-orange-300/80 leading-relaxed">{$t('next.noKey')}</p>
      {:else if suggestions.length === 0}
        <p class="text-[12px] text-ink-700 leading-relaxed">{$t('next.none')}</p>
      {:else}
        <ol class="flex flex-col gap-2">
          {#each suggestions as s (s.track.trackId)}
            <li class="border border-ink-200 bg-ink-50 hover:border-ink-400 rounded-lg p-3 transition-colors">
              <div class="text-[11px] font-semibold uppercase tracking-[0.1em] mb-1.5 {KIND_CLASS[s.kind]}">{$t('next.kind.' + s.kind)}</div>
              <button class="w-full flex items-center gap-3 text-start group" title={$t('next.explore')} on:click={() => focusTrack(s.track.trackId)}>
                <span class="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md font-display font-black text-[11px] min-w-[34px] border" style="color:{color(s.track.camelotKey)}; border-color:{color(s.track.camelotKey)}">{s.track.camelotKey}</span>
                <span class="flex-1 min-w-0">
                  <span class="block text-[13px] text-white font-bold truncate group-hover:underline underline-offset-2">{s.track.name}</span>
                  <span class="block text-[11px] text-ink-800 truncate">{s.track.artist}</span>
                </span>
                <span class="font-mono text-[12px] font-black text-ink-900 tabular-nums">{s.track.bpm.toFixed(1)}</span>
              </button>
              <p class="mt-2 text-[11px] text-ink-800 leading-snug">{reason($t, s)}</p>
              <button class="mt-2 hw-button h-8 px-3 text-[12px] w-full" on:click={() => add(s)}>+ {$t('next.add')}</button>
            </li>
          {/each}
        </ol>
      {/if}
    {/if}
  </div>
</aside>
