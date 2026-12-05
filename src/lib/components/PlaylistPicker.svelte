<script lang="ts">
  // Playlist picker for the top of the workspace. Shows the current choice and its
  // track count; opens a searchable checklist (multi-select, or the whole library).
  import { t } from '../i18n';
  import type { Playlist } from '../types';

  export let playlists: Playlist[] = [];
  /** 'all' = whole collection; otherwise playlist ids. */
  export let selectedIds: string[] = ['all'];
  export let totalTracks = 0;
  /** Tracks in the current selection. */
  export let selectionCount = 0;
  export let label = '';

  let open = false;
  let query = '';
  let root: HTMLElement;
  let searchEl: HTMLInputElement;

  $: filtered = (() => {
    const q = query.trim().toLowerCase();
    return q ? playlists.filter(p => p.name.toLowerCase().includes(q)) : playlists;
  })();

  function pickAll() {
    selectedIds = ['all'];
  }

  /** Click = choose just this playlist. Ctrl/Cmd/Shift-click or the checkbox = add to the selection. */
  function pick(id: string, add: boolean) {
    if (!add) {
      selectedIds = [id];
      open = false;
      return;
    }
    let cur = selectedIds.filter(x => x !== 'all');
    cur = cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id];
    selectedIds = cur.length ? cur : ['all'];
  }

  async function toggle() {
    open = !open;
    if (open) {
      query = '';
      await Promise.resolve();
      searchEl?.focus();
    }
  }

  function onWindowClick(e: MouseEvent) {
    if (open && root && !root.contains(e.target as Node)) open = false;
  }

  // Folder path shown small, playlist name shown big
  const split = (name: string) => {
    const parts = name.split(' / ');
    return { leaf: parts.pop() ?? name, folder: parts.join(' / ') };
  };
</script>

<svelte:window on:click={onWindowClick} on:keydown={(e) => { if (open && e.key === 'Escape') open = false; }} />

<div class="relative" bind:this={root}>
  <button type="button" class="hw-button h-11 px-3.5 gap-2.5 max-w-[300px] justify-between" aria-haspopup="listbox" aria-expanded={open} on:click={toggle}>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-brand-accent-hover flex-shrink-0" aria-hidden="true"><path d="M21 15V6M18.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM12 12H3M16 6H3M12 18H3"/></svg>
    <span class="min-w-0 flex flex-col items-start leading-tight">
      <span class="text-[13px] font-semibold text-white truncate max-w-[200px]">{label}</span>
      <span class="text-[11px] font-normal text-ink-700">{$t('deck.count', { count: selectionCount.toLocaleString() })}</span>
    </span>
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="text-ink-600 flex-shrink-0 transition-transform {open ? 'rotate-180' : ''}" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
  </button>

  {#if open}
    <div class="absolute top-[calc(100%+6px)] start-0 w-[340px] z-50 card shadow-[0_24px_48px_rgba(0,0,0,0.55)] p-2" role="listbox" aria-multiselectable="true">
      {#if playlists.length > 7}
        <input bind:this={searchEl} bind:value={query} type="search" dir="auto" class="hw-input w-full h-9 py-0 text-[13px] mb-2" placeholder={$t('picker.search')} aria-label={$t('picker.search')} />
      {/if}
      <div class="max-h-[50vh] overflow-y-auto hw-scrollbar flex flex-col gap-0.5">
        <button type="button" role="option" aria-selected={selectedIds.includes('all')} class="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-start hover:bg-ink-200 {selectedIds.includes('all') ? 'bg-ink-150' : ''}" on:click={() => { pickAll(); open = false; }}>
          <span class="w-4 h-4 rounded-full border flex items-center justify-center flex-shrink-0 {selectedIds.includes('all') ? 'border-brand-accent bg-brand-accent' : 'border-ink-500'}">
            {#if selectedIds.includes('all')}<span class="w-1.5 h-1.5 rounded-full bg-white"></span>{/if}
          </span>
          <span class="flex-1 min-w-0 text-[13px] font-semibold text-white">{$t('sidebar.allTracksEntire')}</span>
          <span class="text-[12px] text-ink-600 font-mono">{totalTracks.toLocaleString()}</span>
        </button>
        <div class="h-px bg-ink-300 my-1 mx-2"></div>
        {#each filtered as pl (pl.id)}
          {@const s = split(pl.name)}
          {@const on = selectedIds.includes(pl.id)}
          {@const empty = pl.trackIds.length === 0}
          <div role="option" aria-selected={on} aria-disabled={empty} title={empty ? $t('picker.empty') : undefined} class="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg {empty ? 'opacity-45' : 'hover:bg-ink-200'} {on ? 'bg-ink-150' : ''}">
            <input type="checkbox" class="w-4 h-4 accent-[rgb(var(--accent-deep-rgb))] flex-shrink-0 {empty ? 'cursor-not-allowed' : 'cursor-pointer'}" checked={on} disabled={empty && !on} title={$t('picker.add')} aria-label={$t('picker.add')} on:change={() => pick(pl.id, true)} />
            <button type="button" class="flex-1 min-w-0 text-start disabled:cursor-not-allowed" disabled={empty} on:click={(e) => pick(pl.id, e.ctrlKey || e.metaKey || e.shiftKey)}>
              <span class="block text-[13px] {on ? 'text-white font-semibold' : 'text-ink-900'} truncate" title={pl.name}>{s.leaf}</span>
              {#if s.folder}<span class="block text-[11px] text-ink-600 truncate">{s.folder}</span>{/if}
            </button>
            <span class="text-[12px] text-ink-600 font-mono">{empty ? $t('picker.empty') : pl.trackIds.length}</span>
          </div>
        {/each}
      </div>
      <p class="px-2.5 pt-2 pb-1 text-[11px] text-ink-600 border-t border-ink-300 mt-2">{$t('picker.hint')}</p>
    </div>
  {/if}
</div>
