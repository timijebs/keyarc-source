<script lang="ts">
  // One way in. Empty box + button = order the chosen playlist. Type a description
  // and the same button builds a set from it. (Hick's law: one primary action instead
  // of two competing ones.) The prompt is read as you type so you see what KeyArc
  // understood before you press anything; the build itself runs in the worker.
  //
  // Big selection (preferBuild, over 1,000 tracks): sorting takes long and the list would
  // be cut at 1,000 tracks, so the button always builds. An empty box builds the first
  // idea (shown as the placeholder) instead of sorting.
  //
  // Text with nothing KeyArc recognises ("asdf") doesn't build a random hour: the
  // button waits and the second line says what to type.
  import { t } from '../i18n';
  import Tooltip from './Tooltip.svelte';
  import { parsePrompt, type SetPlan, type BuildResult, type PhaseRole } from '../setBuilder';
  import { genreById } from '../genres';

  export let genres: string[] = [];
  /** True when specific playlists (not the whole library) are selected. */
  export let hasSelection = false;
  export let selectionLabel = '';
  export let result: BuildResult | null = null;
  export let busy = false;
  export let sortLabel = '';
  export let optionsOpen = false;
  export let customized = false;
  /** Example prompts made from the selected tracks (see promptSuggestions.ts). English on purpose. */
  export let ideas: string[] = [];
  /** "Ideas from this playlist:" or similar, already translated. */
  export let ideasLabel = '';
  /** Build instead of sort when the box is empty (the whole library is too big to sort). */
  export let preferBuild = false;
  /** How many tracks would be sorted, for the "too big to sort" hint. */
  export let trackCount = 0;
  /** The text in the box. Bindable, so the page can clear it ("Back to sorted playlist"). */
  export let prompt = '';
  export let onSort: () => void;
  export let onBuild: (req: { prompt: string; plan: SetPlan; scope: 'library' | 'selection'; seed?: number }) => void;

  let inputEl: HTMLInputElement;

  // Build from what's selected by default: that's the music the ideas were made from,
  // and what the person is looking at. Switching playlists resets it.
  let scope: 'library' | 'selection' = hasSelection ? 'selection' : 'library';
  let scopeFor = '';
  $: {
    const key = `${hasSelection}|${selectionLabel}`;
    if (key !== scopeFor) {
      scopeFor = key;
      scope = hasSelection ? 'selection' : 'library';
    }
  }

  $: plan = prompt.trim() ? parsePrompt(prompt, genres) : null;
  $: unclear = !!plan && plan.understood === false;

  function go() {
    if (busy) return;
    if (unclear) {
      inputEl?.focus();
      return;
    }
    if (plan) {
      onBuild({ prompt: prompt.trim(), plan, scope });
    } else if (preferBuild) {
      const idea = ideas[0];
      if (idea) {
        prompt = idea;
        onBuild({ prompt: idea, plan: parsePrompt(idea, genres), scope });
      } else {
        inputEl?.focus();
      }
    } else {
      onSort();
    }
  }

  $: building = !!plan || preferBuild;
  $: placeholder = preferBuild && ideas[0] ? $t('deck.placeholderBig', { idea: ideas[0] }) : $t('deck.placeholder');

  function useExample(ex: string) {
    prompt = ex;
    inputEl?.focus();
  }

  export function focus() {
    inputEl?.focus();
  }

  function genreLabel(id: string): string {
    return genreById(id)?.label ?? id.replace(/(^|\s)\p{L}/gu, c => c.toUpperCase());
  }

  const ROLE_CLASS: Record<PhaseRole, string> = {
    warmup: 'text-sky-300 border-sky-500/40 bg-sky-500/10',
    build: 'text-ink-900 border-ink-500 bg-ink-200',
    peak: 'text-brand-accent-hover border-brand-accent/50 bg-brand-accent/12',
    closing: 'text-amber-200 border-amber-400/40 bg-amber-400/10',
    steady: 'text-ink-850 border-ink-500 bg-ink-150',
  };

  // "/" jumps to the prompt from anywhere (unless already typing somewhere)
  function onWindowKey(e: KeyboardEvent) {
    const el = e.target as HTMLElement;
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(el.tagName) && !el.isContentEditable) {
      e.preventDefault();
      inputEl?.focus();
    }
  }
</script>

<svelte:window on:keydown={onWindowKey} />

<form class="flex items-center gap-2 flex-1 min-w-0" on:submit|preventDefault={go}>
  <div class="relative flex-1 min-w-0">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="absolute start-3 top-1/2 -translate-y-1/2 text-ink-600 pointer-events-none" aria-hidden="true"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg>
    <input
      bind:this={inputEl}
      bind:value={prompt}
      type="text"
      autocomplete="off"
      spellcheck="false"
      dir="auto"
      class="hw-input w-full h-11 !ps-10 !pe-9 text-[14px]"
      {placeholder}
      aria-label={$t('builder.title')}
      title={$t('deck.shortcut')}
    />
    {#if prompt}
      <button type="button" class="absolute end-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md text-ink-600 hover:text-white hover:bg-ink-300 flex items-center justify-center" aria-label={$t('deck.clear')} on:click={() => { prompt = ''; inputEl.focus(); }}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
      </button>
    {/if}
  </div>

  <button type="submit" class="btn-primary h-11 px-5 whitespace-nowrap min-w-[150px]" disabled={busy || unclear} title={preferBuild && !plan ? $t('deck.bigLibrary', { count: trackCount.toLocaleString() }) : undefined}>
    {#if busy}
      <span class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
    {:else if building}
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" aria-hidden="true"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg>
    {:else}
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" aria-hidden="true"><path d="M3 6h11M3 12h8M3 18h5M17 4v16M17 20l-3-3M17 20l3-3"/></svg>
    {/if}
    {building ? $t('deck.build') : sortLabel}
  </button>

  <button type="button" class="hw-button h-11 px-3.5 relative {optionsOpen ? 'border-brand-accent/60 text-white bg-ink-200' : ''}" aria-expanded={optionsOpen} aria-controls="keyarc-options" on:click={() => (optionsOpen = !optionsOpen)}>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/></svg>
    <span class="hidden xl:inline">{$t('deck.options')}</span>
    {#if customized}<span class="absolute -top-1 -end-1 w-2.5 h-2.5 rounded-full bg-brand-accent ring-2 ring-ink-50" title={$t('options.saved')}></span>{/if}
  </button>
</form>

<!-- Second line: examples, or what KeyArc understood -->
<div class="basis-full flex items-center gap-2 flex-wrap min-h-[26px] text-[12px]">
  {#if plan && unclear}
    <span class="text-amber-300/90" role="status">{$t('deck.unclear')}</span>
  {:else if plan}
    <span class="text-ink-600">{$t('builder.understood')}</span>
    {#if plan.defaultDuration}
      <span class="font-mono text-ink-700" title={$t('builder.defaultMinutesHint')}>{$t('builder.defaultMinutes', { count: plan.durationMin })}</span>
    {:else}
      <span class="font-mono font-semibold text-white">{$t('builder.minutes', { count: plan.durationMin })}</span>
    {/if}
    {#each plan.phases as ph, i}
      {#if i > 0}<span class="text-ink-500" aria-hidden="true">→</span>{/if}
      <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border font-semibold {ROLE_CLASS[ph.role]}">
        <span>{ph.genres.length ? ph.genres.map(genreLabel).join(' + ') : $t('builder.anyGenre')}</span>
        {#if ph.bpmMin !== undefined}<span class="font-mono opacity-80">{ph.bpmMin}–{ph.bpmMax}</span>{/if}
        {#if ph.minutes}<span class="font-mono opacity-80">{ph.minutes}′</span>{/if}
        <span class="text-[10px] opacity-80">{$t('builder.role.' + ph.role)}</span>
      </span>
    {/each}
    {#if hasSelection}
      <span class="ms-2 text-ink-600">{$t('deck.from')}</span>
      <span class="inline-flex rounded-md border border-ink-300 overflow-hidden" role="radiogroup" aria-label={$t('builder.scope')}>
        <button type="button" role="radio" aria-checked={scope === 'library'} class="px-2 py-0.5 {scope === 'library' ? 'bg-ink-300 text-white' : 'text-ink-700 hover:text-white'}" on:click={() => (scope = 'library')}>{$t('builder.scopeLibrary')}</button>
        <button type="button" role="radio" aria-checked={scope === 'selection'} class="px-2 py-0.5 max-w-[180px] truncate {scope === 'selection' ? 'bg-ink-300 text-white' : 'text-ink-700 hover:text-white'}" on:click={() => (scope = 'selection')}>{selectionLabel}</button>
      </span>
    {/if}
    <Tooltip text={$t('builder.help')} position="bottom" />
  {:else if ideas.length}
    <span class="text-ink-600">{ideasLabel}</span>
    {#each ideas as ex}
      <button type="button" dir="ltr" class="px-2.5 py-0.5 rounded-full border border-ink-300 bg-ink-100 text-ink-800 hover:text-white hover:border-ink-500 transition-colors" on:click={() => useExample(ex)}>{ex}</button>
    {/each}
    {#if preferBuild}<Tooltip text={$t('deck.bigLibrary', { count: trackCount.toLocaleString() })} position="bottom" />{/if}
  {:else if preferBuild}
    <span class="text-ink-600">{$t('deck.bigLibrary', { count: trackCount.toLocaleString() })}</span>
  {:else}
    <span class="text-ink-600">{$t('deck.or')}</span>
    <Tooltip text={$t('builder.help')} position="bottom" />
  {/if}

  {#if result && result.trackIds.length === 0}
    <span class="ms-auto text-orange-300">{$t('builder.noTracks')}</span>
  {:else if result?.short}
    <span class="ms-auto text-orange-300" title={$t('builder.shortHint')}>⚠ {$t('builder.short')}</span>
  {:else if result?.phases.some(p => p.matchedByBpm && p.genres.length > 0)}
    <span class="ms-auto text-ink-600" title={$t('builder.bpmFallback')}>ⓘ {$t('builder.bpmFallbackShort')}</span>
  {/if}
</div>
