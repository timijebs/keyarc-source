<script lang="ts">
  // First screen. Shows the product instead of describing it: a short playlist that
  // re-orders itself into key, next to the one way in (the file). The promises that
  // matter before someone hands over their library (where it runs, what it touches,
  // what it costs) are a plain spec sheet. Phones get a "use your computer" card,
  // because the Rekordbox export lives on the computer.
  import { onMount } from 'svelte';
  import { flip } from 'svelte/animate';
  import { t } from '../i18n';
  import { getHarmonicRelationship, type HarmonicRelationship } from '../sequencer';
  import { SOURCE_URL, FEEDBACK_URL } from '../links';

  export let isLoading = false;
  export let onFile: (file: File) => void;
  export let onHelp: () => void;
  export let onSupport: () => void;

  let fileInput: HTMLInputElement;
  let dragging = false;
  let dragDepth = 0;
  let error = '';
  let copied = false;

  function take(file: File | undefined | null) {
    if (!file) return;
    if (!/\.xml$/i.test(file.name)) {
      error = $t('landing.notXml');
      return;
    }
    error = '';
    onFile(file);
  }

  // The whole page is a drop target, so there is no box to aim for.
  const hasFiles = (e: DragEvent) => [...(e.dataTransfer?.types ?? [])].includes('Files');
  function onDragEnter(e: DragEvent) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth++;
    dragging = true;
  }
  function onDragLeave() {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dragging = false;
  }
  function onDrop(e: DragEvent) {
    e.preventDefault();
    dragging = false;
    dragDepth = 0;
    take(e.dataTransfer?.files?.[0]);
  }

  async function copyLink() {
    const url = location.origin + '/';
    try {
      if (navigator.share) {
        await navigator.share({ title: 'KeyArc', url });
        return;
      }
      await navigator.clipboard.writeText(url);
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch { /* share sheet dismissed or clipboard blocked */ }
  }

  // --- The demo: made-up tracks, first in playlist order, then in KeyArc's order ---
  type DemoTrack = { id: number; title: string; artist: string; key: string; bpm: number };
  const TRACKS: DemoTrack[] = [
    { id: 1, title: 'Low Tide', artist: 'Mara Venn', key: '8A', bpm: 120 },
    { id: 2, title: 'Glass Hours', artist: 'Teodor Hale', key: '9A', bpm: 121 },
    { id: 3, title: 'Night Swim', artist: 'Odile & Kerr', key: '9B', bpm: 122 },
    { id: 4, title: 'Paper Lanterns', artist: 'Juno Arkade', key: '10B', bpm: 123 },
    { id: 5, title: 'Static Bloom', artist: 'Remi Sato', key: '10A', bpm: 124 },
    { id: 6, title: 'Second Floor', artist: 'Ines Mora', key: '11A', bpm: 125 },
    { id: 7, title: 'Afterglow Unit', artist: 'Kasimir', key: '11B', bpm: 126 },
  ];
  const BEFORE = [4, 1, 7, 3, 5, 2, 6];
  const AFTER = [1, 2, 3, 4, 5, 6, 7];

  let sorted = false;
  $: rows = (sorted ? AFTER : BEFORE).map(id => TRACKS.find(tr => tr.id === id)!);
  $: moves = rows.map((r, i) => (i === 0 ? null : getHarmonicRelationship(rows[i - 1].key, r.key)));
  $: clashes = moves.filter(m => m === 'INCOMPATIBLE').length;

  const keyColor = (k: string) => `var(--color-camelot-${parseInt(k, 10)})`;

  function badge(rel: HarmonicRelationship | null, prevKey: string, key: string): { text: string; cls: string } {
    switch (rel) {
      case 'SAME': return { text: '=', cls: 'text-ink-800 border-ink-400' };
      case 'RELATIVE': return { text: 'A/B', cls: 'text-sky-300 border-sky-500/40 bg-sky-500/10' };
      case 'ADJACENT': {
        const up = (parseInt(prevKey, 10) % 12) + 1 === parseInt(key, 10);
        return { text: up ? '+1' : '-1', cls: 'text-ink-900 border-ink-400 bg-ink-200' };
      }
      case 'PLUS_2': return { text: '+2', cls: 'text-brand-accent-hover border-brand-accent/50 bg-brand-accent/15' };
      case 'PLUS_7': return { text: '+7', cls: 'text-amber-300 border-amber-400/50 bg-amber-500/15' };
      default: return { text: $t('table.clashBadge'), cls: 'text-red-400 border-red-500/50 bg-red-500/10' };
    }
  }

  let reduceMotion = false;
  onMount(() => {
    reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    // Play the re-order once, so the first thing people see is what KeyArc does.
    if (reduceMotion) { sorted = true; return; }
    const id = setTimeout(() => (sorted = true), 1400);
    return () => clearTimeout(id);
  });

  const SPEC = [
    // "Never uploaded" is a claim; the code link lets people check it
    { label: 'landing.specRuns', value: 'landing.specRunsV', link: SOURCE_URL, linkLabel: 'landing.readCode' },
    { label: 'landing.specLibrary', value: 'landing.specLibraryV' },
    { label: 'landing.specPrice', value: 'landing.specPriceV' },
  ];
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="h-full overflow-y-auto hw-scrollbar relative"
  on:dragenter={onDragEnter}
  on:dragover={(e) => { if (hasFiles(e)) e.preventDefault(); }}
  on:dragleave={onDragLeave}
  on:drop={onDrop}
>
  {#if dragging}
    <div class="fixed inset-3 z-50 rounded-2xl border-2 border-dashed border-brand-accent bg-ink-0/85 backdrop-blur-sm flex items-center justify-center pointer-events-none">
      <span class="font-display font-bold text-[24px] text-white">{$t('landing.dropNow')}</span>
    </div>
  {/if}

  <section class="max-w-[1180px] mx-auto px-4 sm:px-8 pt-10 sm:pt-16 lg:pt-20 pb-12 grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-10 lg:gap-16 items-start">
    <!-- Left: what it is, and the way in -->
    <div class="min-w-0">
      <h1 class="font-display font-bold text-white text-[38px] sm:text-[54px] leading-[1.02] tracking-[-0.03em] text-balance [word-break:auto-phrase]">{$t('landing.title')}</h1>
      <p class="mt-5 text-ink-800 text-[16px] sm:text-[17px] leading-relaxed max-w-[480px]">{$t('landing.subtitle')}</p>

      <!-- Phones: this needs a computer -->
      <div class="md:hidden mt-7 rounded-xl border border-ink-300 bg-ink-100 p-4">
        <p class="text-[15px] font-semibold text-white">{$t('landing.phoneTitle')}</p>
        <p class="mt-1.5 text-[14px] text-ink-800 leading-relaxed">{$t('landing.phoneBody')}</p>
        <button type="button" class="btn-primary w-full h-11 mt-4" on:click={copyLink}>
          {copied ? $t('landing.copied') : $t('landing.copyLink')}
        </button>
      </div>

      <!-- Computers: one button, or drop the file anywhere -->
      <div class="hidden md:block mt-8">
        <input type="file" accept=".xml,text/xml,application/xml" class="hidden" bind:this={fileInput} on:change={(e) => take(e.currentTarget.files?.[0])} />
        <div class="flex items-center gap-4 flex-wrap">
          <button type="button" class="btn-primary h-12 px-6 text-[15px]" disabled={isLoading} on:click={() => fileInput.click()}>
            {#if isLoading}
              <span class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
              {$t('sidebar.processing')}
            {:else}
              {$t('landing.cta')}
            {/if}
          </button>
          <span class="text-[13px] text-ink-600">{$t('landing.dropAnywhere')}</span>
        </div>
        {#if error}
          <p class="mt-3 text-[13px] text-orange-300" role="alert">{error}</p>
        {/if}
        <p class="mt-4 flex flex-wrap items-baseline gap-x-2.5 gap-y-1 text-[13px] text-ink-700">
          <span class="rich">{@html $t('landing.exportHint')}</span>
          <button type="button" class="font-semibold text-brand-accent-hover hover:text-white underline underline-offset-4 decoration-brand-accent/40" on:click={onHelp}>{$t('landing.howTo')}</button>
        </p>
        <p class="rich mt-1.5 text-[13px] text-ink-600">{@html $t('landing.keyTip')}</p>
      </div>

      <!-- Spec sheet -->
      <dl class="mt-10 max-w-[480px] border-t border-ink-300">
        {#each SPEC as s}
          <div class="grid grid-cols-[96px_minmax(0,1fr)] sm:grid-cols-[120px_minmax(0,1fr)] gap-4 py-3 border-b border-ink-200">
            <dt class="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-600 pt-[3px]">{$t(s.label)}</dt>
            <dd class="text-[14px] text-ink-850 leading-snug">
              {$t(s.value)}
              {#if s.link}
                <a href={s.link} target="_blank" rel="noopener noreferrer" class="ms-1 whitespace-nowrap text-brand-accent-hover hover:text-white underline underline-offset-2 decoration-brand-accent/40">{$t(s.linkLabel)} ↗</a>
              {/if}
            </dd>
          </div>
        {/each}
      </dl>
    </div>

    <!-- Right: the product doing its job -->
    <figure class="min-w-0 rounded-xl border border-ink-300 bg-ink-100 shadow-[0_24px_60px_rgba(0,0,0,0.35)] overflow-hidden" dir="ltr">
      <div class="flex items-center justify-between gap-3 px-3 sm:px-4 h-12 border-b border-ink-200 bg-ink-50/60">
        <div class="inline-flex rounded-lg border border-ink-300 bg-ink-0 p-0.5 text-[12px] font-semibold" role="radiogroup" aria-label={$t('landing.demoNote')}>
          <button type="button" role="radio" aria-checked={!sorted} class="px-2.5 h-7 rounded-md transition-colors {!sorted ? 'bg-ink-300 text-white' : 'text-ink-700 hover:text-white'}" on:click={() => (sorted = false)}>{$t('landing.before')}</button>
          <button type="button" role="radio" aria-checked={sorted} class="px-2.5 h-7 rounded-md transition-colors {sorted ? 'bg-ink-300 text-white' : 'text-ink-700 hover:text-white'}" on:click={() => (sorted = true)}>{$t('landing.after')}</button>
        </div>
        {#if sorted}
          <span class="text-[12px] font-semibold text-emerald-300 whitespace-nowrap">✓ {$t('landing.inKey')}</span>
        {:else}
          <span class="text-[12px] font-semibold text-red-400 whitespace-nowrap">{$t('landing.clashes', { count: clashes })}</span>
        {/if}
      </div>

      <div class="grid grid-cols-[24px_52px_40px_minmax(0,1fr)_48px] sm:grid-cols-[28px_56px_44px_minmax(0,1fr)_52px] gap-2 sm:gap-3 px-3 sm:px-4 h-8 items-center text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-600 border-b border-ink-200">
        <span>#</span><span>{$t('table.key')}</span><span>{$t('table.bpm')}</span><span>{$t('table.title')}</span><span class="text-end">{$t('table.move')}</span>
      </div>
      <ol>
        {#each rows as r, i (r.id)}
          {@const m = moves[i]}
          <li animate:flip={{ duration: reduceMotion ? 0 : 650 }} class="grid grid-cols-[24px_52px_40px_minmax(0,1fr)_48px] sm:grid-cols-[28px_56px_44px_minmax(0,1fr)_52px] gap-2 sm:gap-3 px-3 sm:px-4 h-12 items-center border-b border-ink-200/70 last:border-b-0 bg-ink-100">
            <span class="font-mono text-[12px] text-ink-600">{i + 1}</span>
            <span>
              <span class="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md font-display font-bold text-[12px] min-w-[38px] border" style="color: {keyColor(r.key)}; border-color: color-mix(in srgb, {keyColor(r.key)} 35%, transparent); background: color-mix(in srgb, {keyColor(r.key)} 9%, transparent);">{r.key}</span>
            </span>
            <span class="font-mono text-[13px] text-ink-850">{r.bpm}</span>
            <span class="min-w-0 truncate text-[13px]"><span class="text-white font-medium">{r.title}</span> <span class="text-ink-600">· {r.artist}</span></span>
            <span class="text-end">
              {#if m}
                {@const b = badge(m, rows[i - 1].key, r.key)}
                <span class="move-badge {b.cls}">{b.text}</span>
              {/if}
            </span>
          </li>
        {/each}
      </ol>
      <figcaption class="px-3 sm:px-4 py-2.5 border-t border-ink-200 bg-ink-50/60 flex items-center justify-between gap-3 text-[11px] text-ink-600">
        <span>{$t('landing.demoNote')}</span>
        {#if sorted}<span class="font-mono">{rows[0].bpm} → {rows[rows.length - 1].bpm} BPM</span>{/if}
      </figcaption>
    </figure>
  </section>

  <footer class="max-w-[1180px] mx-auto px-4 sm:px-8 pb-8">
    <div class="pt-5 border-t border-ink-200 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[12px] text-ink-600">
      <span>{$t('landing.disclaimer')}</span>
      <span class="flex flex-wrap items-center gap-x-4 gap-y-2">
        <a href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer" class="hover:text-white transition-colors" title={$t('common.reportHint')}>{$t('common.report')} ↗</a>
        <button type="button" class="hover:text-white transition-colors" on:click={onSupport}>☕ {$t('success.cta')} · {$t('success.supporterTitle')}</button>
      </span>
    </div>
  </footer>
</div>
