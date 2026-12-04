<script lang="ts">
  // Sequencing options, folded away by default (progressive disclosure): the
  // defaults suit most sets, so beginners never need to open this.
  import { t } from '../i18n';
  import Tooltip from './Tooltip.svelte';
  import type { SequencingMode, SequencingStrategy } from '../presets';

  export let strategy: SequencingStrategy;
  export let mode: SequencingMode;
  export let tolerance: number;
  export let hasStoredPreset = false;
  export let customized = false;
  export let help: Record<string, string>;
  export let onChange: () => void;
  export let onReset: () => void;
  export let onClose: () => void;

  function setStrategy(v: SequencingStrategy) { strategy = v; onChange(); }
  function setMode(v: SequencingMode) { mode = v; onChange(); }
</script>

{#snippet segment(options: { value: string; label: string }[], current: string, pick: (v: any) => void, name: string)}
  <div class="inline-flex w-full rounded-lg border border-ink-300 bg-ink-0 p-0.5" role="radiogroup" aria-label={name}>
    {#each options as o}
      <button type="button" role="radio" aria-checked={current === o.value}
        class="flex-1 px-3 h-8 rounded-md text-[13px] font-semibold transition-colors whitespace-nowrap {current === o.value ? 'bg-ink-300 text-white' : 'text-ink-700 hover:text-white'}"
        on:click={() => pick(o.value)}>{o.label}</button>
    {/each}
  </div>
{/snippet}

<div id="keyarc-options" class="basis-full card bg-ink-100/70 p-4 grid gap-5 md:grid-cols-[1fr_1fr_1fr_auto] items-end">
  <div class="flex flex-col gap-2 min-w-0">
    <span class="flex items-center gap-1.5 text-[12px] font-semibold text-ink-850">{$t('options.strategy')} <Tooltip text={help.STRATEGY} position="bottom" /></span>
    {@render segment([{ value: 'pure', label: $t('options.natural') }, { value: 'forced', label: $t('options.forced') }], strategy, setStrategy, $t('options.strategy'))}
  </div>

  <div class="flex flex-col gap-2 min-w-0">
    <span class="flex items-center gap-1.5 text-[12px] font-semibold text-ink-850">{$t('options.harmonicMode')} <Tooltip text={help.HARMONIC_MODE} position="bottom" /></span>
    {@render segment([{ value: 'safe', label: $t('options.modeSafeShort') }, { value: 'club', label: $t('options.modeClubShort') }], mode, setMode, $t('options.harmonicMode'))}
  </div>

  <div class="flex flex-col gap-2 min-w-0">
    <span class="flex items-center justify-between gap-1.5 text-[12px] font-semibold text-ink-850">
      <span class="flex items-center gap-1.5">{$t('options.bpmTolerance')} <Tooltip text={help.BPM_TOLERANCE} position="bottom" /></span>
      <span class="font-mono text-brand-accent-hover">±{Number(tolerance).toFixed(1)}%</span>
    </span>
    <input type="range" min="0" max="10" step="0.5" bind:value={tolerance} on:change={onChange} class="w-full h-8 accent-[rgb(var(--accent-deep-rgb))] cursor-pointer" aria-label={$t('options.bpmTolerance')} dir="ltr" />
  </div>

  <div class="flex items-center gap-2 md:pb-0.5">
    {#if customized}
      <button type="button" class="text-[12px] font-semibold text-ink-700 hover:text-white px-2 h-8 rounded-md hover:bg-ink-200" title={$t('options.resetHint')} on:click={onReset}>{$t('options.reset')}</button>
    {/if}
    <button type="button" class="hw-button h-8 px-3" on:click={onClose}>{$t('common.done')}</button>
  </div>
  {#if hasStoredPreset}
    <p class="md:col-span-4 -mt-2 text-[11px] text-ink-600">● {$t('options.savedHint')}</p>
  {/if}
</div>
