<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { dir } from '../i18n';
  export let text: string;
  export let position: 'top' | 'bottom' | 'bottom-right' | 'left' | 'right' = 'bottom';

  let triggerEl: HTMLElement;
  let tooltipEl: HTMLElement;
  let isHovered = false;

  // Mirror left/right placement for right-to-left languages
  const MIRROR: Record<string, typeof position> = { left: 'right', right: 'left' };
  $: placement = $dir === 'rtl' ? (MIRROR[position] ?? position) : position;
  
  function updatePosition() {
    if (!triggerEl || !tooltipEl || !isHovered) return;
    
    const rect = triggerEl.getBoundingClientRect();
    let top = 0;
    let left = 0;
    
    // Calculate base position with 8px gap
    if (placement === 'top') {
      top = rect.top - tooltipEl.offsetHeight - 8;
      left = rect.left + (rect.width / 2) - (tooltipEl.offsetWidth / 2);
    } else if (placement === 'bottom') {
      top = rect.bottom + 8;
      left = rect.left + (rect.width / 2) - (tooltipEl.offsetWidth / 2);
    } else if (placement === 'bottom-right') {
      top = rect.bottom + 8;
      left = rect.right - tooltipEl.offsetWidth;
    } else if (placement === 'left') {
      top = rect.top + (rect.height / 2) - (tooltipEl.offsetHeight / 2);
      left = rect.left - tooltipEl.offsetWidth - 8;
    } else if (placement === 'right') {
      top = rect.top + (rect.height / 2) - (tooltipEl.offsetHeight / 2);
      left = rect.right + 8;
    }
    
    // Viewport boundary checks
    if (left < 8) left = 8;
    if (left + tooltipEl.offsetWidth > window.innerWidth - 8) {
      left = window.innerWidth - tooltipEl.offsetWidth - 8;
    }
    if (top < 8) top = 8;
    if (top + tooltipEl.offsetHeight > window.innerHeight - 8) {
      top = window.innerHeight - tooltipEl.offsetHeight - 8;
    }
    
    tooltipEl.style.top = `${top}px`;
    tooltipEl.style.left = `${left}px`;
  }

  function handleShow() {
    isHovered = true;
    setTimeout(() => {
      if (isHovered) updatePosition();
    }, 0);
  }

  function handleHide() {
    isHovered = false;
  }

  onMount(() => {
    document.body.appendChild(tooltipEl);
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
  });

  onDestroy(() => {
    if (tooltipEl && tooltipEl.parentNode) {
      tooltipEl.parentNode.removeChild(tooltipEl);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    }
  });
</script>

<div 
  bind:this={triggerEl} 
  class="relative inline-flex items-center justify-center cursor-help rounded-full focus-visible:outline-2 focus-visible:outline-brand-accent" 
  role="button"
  aria-label={text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()}
  tabindex="0"
  on:mouseenter={handleShow} 
  on:mouseleave={handleHide}
  on:focus={handleShow}
  on:blur={handleHide}
>
  <slot>
    <div class="w-4 h-4 rounded-full border border-ink-500 flex items-center justify-center text-[10px] font-sans font-semibold text-ink-600 hover:bg-brand-accent-deep hover:text-white hover:border-brand-accent transition-colors">
      ?
    </div>
  </slot>
</div>

<div 
  bind:this={tooltipEl} 
  class="fixed w-72 bg-ink-150 border border-ink-400 text-ink-850 text-[12px] leading-relaxed font-sans p-3 rounded-lg pointer-events-none z-[9999999] normal-case tracking-normal text-start shadow-[0_12px_32px_rgba(0,0,0,0.6)] transition-opacity duration-150"
  style="opacity: {isHovered ? '1' : '0'}; visibility: {isHovered ? 'visible' : 'hidden'};"
>
  {@html text}
</div>
