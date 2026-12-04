<script lang="ts">
  // KeyArc mark: three tracks rising along an arc (a set moving up through keys),
  // plus the wordmark.
  export let size = 28;
  export let wordmark = true;
</script>

<span class="inline-flex items-center gap-2.5 select-none" dir="ltr">
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" class="flex-shrink-0">
    <defs>
      <linearGradient id="ka-arc" x1="7" y1="25" x2="25" y2="7" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="rgb(var(--accent-deep-rgb))" />
        <stop offset="1" stop-color="rgb(var(--accent-hover-rgb))" />
      </linearGradient>
    </defs>
    <rect x="0.5" y="0.5" width="31" height="31" rx="8.5" fill="rgb(var(--accent-rgb) / 0.12)" stroke="rgb(var(--accent-rgb) / 0.35)" />
    <path d="M7 25 C 9 14, 15 8, 25 7" stroke="url(#ka-arc)" stroke-width="2.6" stroke-linecap="round" />
    <circle cx="7" cy="25" r="2.4" fill="rgb(var(--accent-deep-rgb))" />
    <circle cx="13" cy="12.25" r="2.7" fill="rgb(var(--accent-rgb))" />
    <circle cx="25" cy="7" r="3.2" fill="#fff" />
  </svg>
  {#if wordmark}
    <span class="font-display font-bold tracking-[-0.02em] leading-none text-white" style="font-size: {Math.round(size * 0.72)}px">Key<span class="text-brand-accent-hover">Arc</span></span>
  {/if}
</span>
