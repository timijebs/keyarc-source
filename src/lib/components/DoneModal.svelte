<script lang="ts">
  // After a save. Finish the job first: the file is useless until it is in Rekordbox,
  // so the import steps lead. The coffee ask comes after the value has landed
  // (gratitude is highest right after a win) but only in full the first time;
  // later saves get a one-line link, so regulars aren't nagged.
  //
  // Saved over the same file as last time (Chrome/Edge, see saveFile.ts)? Then Rekordbox
  // already reads it, so only "refresh" and "import" are left: show those two, with the
  // full steps one click away for anyone who hasn't set Rekordbox up yet.
  import { onMount } from 'svelte';
  import { t } from '../i18n';
  import SupporterWall from './SupporterWall.svelte';
  import { SUPPORT_URL, type Supporter } from '../supporters';
  import type { SaveMethod } from '../saveFile';
  import { FEEDBACK_URL } from '../links';

  export let fileName = '';
  export let method: SaveMethod = 'download';
  export let supporters: Supporter[] = [];
  export let onClose: () => void;

  const ASKED_KEY = 'keyarc.supportAsked';
  let fullAsk = true;

  onMount(() => {
    try {
      fullAsk = localStorage.getItem(ASKED_KEY) !== '1';
      localStorage.setItem(ASKED_KEY, '1');
    } catch { /* storage blocked: just show the full card */ }
  });

  const STEPS = [
    { title: 'import.step1Title', body: 'import.step1Body' },
    { title: 'import.step2Title', body: 'import.step2Body' },
    { title: 'import.step3Title', body: 'import.step3Body' },
  ];
  const QUICK = [
    { title: 'done.refreshTitle', body: 'done.refreshBody' },
    { title: 'import.step3Title', body: 'import.step3Body' },
  ];

  let showAll = method !== 'replaced';
  $: steps = showAll ? STEPS : QUICK;
  $: savedLine = method === 'replaced' ? 'done.replaced' : method === 'picked' ? 'done.savedAs' : 'done.saved';
  $: tip = method === 'picked' ? 'done.nextTimePicked' : method === 'download' ? 'done.nextTimeDownload' : '';
</script>

<div class="fixed inset-0 z-[999999] bg-ink-0/75 backdrop-blur-md flex items-center justify-center p-4" role="presentation" on:click|self={onClose}>
  <div class="relative w-full max-w-[480px] max-h-[calc(100vh-2rem)] overflow-y-auto hw-scrollbar rounded-2xl border border-ink-300 bg-ink-100 shadow-[0_32px_80px_rgba(0,0,0,0.55)] animate-modal-pop" role="dialog" aria-modal="true" aria-labelledby="done-title">
    <div class="absolute inset-x-0 top-0 h-40 bg-[radial-gradient(ellipse_at_top,rgb(var(--accent-rgb)/0.18),transparent_70%)] pointer-events-none" aria-hidden="true"></div>
    <button type="button" class="absolute top-3 end-3 z-20 w-8 h-8 rounded-lg flex items-center justify-center text-ink-600 hover:text-white hover:bg-white/5" aria-label={$t('common.close')} on:click={onClose}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
    </button>

    <div class="relative px-6 pt-8 pb-4 flex items-start gap-4">
      <span class="w-11 h-11 rounded-full bg-emerald-500/15 ring-1 ring-emerald-400/40 flex items-center justify-center flex-shrink-0 animate-icon-pop" aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round" class="text-emerald-300"><polyline points="20 6 9 17 4 12"></polyline></svg>
      </span>
      <div class="min-w-0 pe-6">
        <h2 id="done-title" class="text-[20px] font-display font-bold text-white">{$t('success.title')}</h2>
        <p class="mt-1 text-[13px] text-ink-700 break-words">{$t(savedLine, { file: fileName })}</p>
      </div>
    </div>

    <div class="relative px-6 pb-2">
      <h3 class="eyebrow mb-3">{showAll ? $t('done.importTitle') : $t('done.quickTitle')}</h3>
      <ol class="flex flex-col gap-3">
        {#each steps as s, i}
          <li class="flex gap-3">
            <span class="w-6 h-6 rounded-full bg-ink-300 text-white font-display font-bold text-[12px] flex items-center justify-center flex-shrink-0 mt-0.5">{i + 1}</span>
            <div class="min-w-0">
              <div class="text-[14px] font-semibold text-white">{$t(s.title)}</div>
              <div class="text-[13px] text-ink-800 leading-relaxed rich">{@html $t(s.body)}</div>
            </div>
          </li>
        {/each}
      </ol>
      {#if !showAll}
        <button type="button" class="mt-3 text-[12px] text-ink-700 hover:text-white underline underline-offset-2 decoration-ink-500" on:click={() => (showAll = true)}>{$t('done.allSteps')}</button>
      {:else}
        {#if tip}
          <p class="mt-3 text-[12px] text-ink-800 leading-relaxed rich" data-tip={method}>{@html $t(tip, { file: fileName })}</p>
        {/if}
        <p class="mt-2 text-[12px] text-ink-600">{$t('import.note')}</p>
      {/if}
    </div>

    <div class="relative px-6 pt-4 pb-5">
      <button type="button" class="btn-primary w-full h-11" on:click={onClose}>{$t('common.done')}</button>
      <p class="mt-2.5 text-center text-[12px] text-ink-600">
        {$t('done.problem')}
        <a href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer" class="ms-1 text-ink-700 hover:text-white underline underline-offset-2 decoration-ink-500" title={$t('common.reportHint')}>{$t('common.report')} ↗</a>
      </p>
    </div>

    {#if fullAsk}
      <div class="relative mx-6 mb-6 rounded-xl border border-ink-300 bg-ink-50/80 p-4">
        <div class="flex items-start gap-3">
          <span class="text-[22px] leading-none" aria-hidden="true">☕</span>
          <div class="min-w-0 flex-1">
            <div class="text-[14px] font-semibold text-white">{$t('done.supportTitle')}</div>
            <p class="mt-0.5 text-[13px] text-ink-700 leading-snug">{$t('done.supportBody')}</p>
            {#if supporters.length >= 3}
              <div class="mt-3"><SupporterWall {supporters} limit={8} compact /></div>
            {/if}
            <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer" class="hw-button h-9 px-4 mt-3 border-brand-accent/50 hover:border-brand-accent">{$t('success.cta')}</a>
          </div>
        </div>
      </div>
    {:else}
      <div class="relative px-6 pb-5 -mt-2 text-center">
        <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer" class="text-[12px] text-ink-600 hover:text-white transition-colors">☕ {$t('success.cta')}</a>
      </div>
    {/if}
  </div>
</div>
