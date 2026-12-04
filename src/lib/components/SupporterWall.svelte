<script lang="ts">
  import { t } from '../i18n';
  import { linkLabel, type Supporter } from '../supporters';

  /** Already-cleaned supporters, newest first. */
  export let supporters: Supporter[] = [];
  /** Show at most this many names (0 = all). */
  export let limit = 0;
  /** Compact chips (popup preview) or roomier cards (full wall). */
  export let compact = false;

  $: shown = limit > 0 ? supporters.slice(0, limit) : supporters;
  $: hidden = supporters.length - shown.length;

  const initials = (name: string) =>
    name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => [...w][0]).join('').toLocaleUpperCase();
</script>

{#if supporters.length === 0}
  <!-- Empty wall: one inviting placeholder slot -->
  <div class="{compact ? 'inline-flex' : 'flex justify-center'} items-center gap-2 rounded-full border border-dashed border-brand-accent/50 bg-brand-accent/5 px-3 py-1.5 text-[12px] font-semibold text-ink-850">
    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" class="text-brand-accent" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
    {$t('wall.yourName')}
  </div>
{:else if compact}
  <ul class="flex flex-wrap gap-1.5" aria-label={$t('success.supporterTitle')}>
    {#each shown as s (s.name)}
      <li>
        {#if s.url}
          <a href={s.url} target="_blank" rel="noopener noreferrer nofollow ugc" class="inline-flex items-center gap-1.5 rounded-full border border-ink-400 bg-ink-150 px-2.5 py-1 text-[11px] font-semibold text-ink-900 hover:border-brand-accent hover:text-white transition-colors">{s.name}</a>
        {:else}
          <span class="inline-flex items-center rounded-full border border-ink-400 bg-ink-150 px-2.5 py-1 text-[11px] font-semibold text-ink-900">{s.name}</span>
        {/if}
      </li>
    {/each}
    {#if hidden > 0}
      <li><span class="inline-flex items-center rounded-full px-2 py-1 text-[11px] font-semibold text-ink-700">{$t('wall.more', { count: hidden })}</span></li>
    {/if}
  </ul>
{:else}
  <ul class="grid grid-cols-1 sm:grid-cols-2 gap-2" aria-label={$t('success.supporterTitle')}>
    {#each shown as s (s.name)}
      <li class="flex items-center gap-3 rounded-lg border border-ink-300 bg-ink-150 px-3 py-2.5 hover:border-ink-500 transition-colors min-w-0">
        <div class="w-8 h-8 rounded-full bg-gradient-to-br from-brand-accent to-brand-accent-deep flex items-center justify-center text-[11px] font-black text-white flex-shrink-0" aria-hidden="true">{initials(s.name)}</div>
        <div class="min-w-0 flex flex-col">
          <span class="text-[13px] font-bold text-ink-900 truncate">{s.name}</span>
          {#if s.url}
            <a href={s.url} target="_blank" rel="noopener noreferrer nofollow ugc" class="text-[11px] text-ink-700 hover:text-brand-accent-hover truncate transition-colors">{linkLabel(s.url)} ↗</a>
          {/if}
        </div>
      </li>
    {/each}
  </ul>
{/if}
