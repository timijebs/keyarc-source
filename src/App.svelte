<script lang="ts">
  // KeyArc main page.
  //
  // Layout rules (Dec 2026 revamp):
  //  - Before a file is loaded: a landing screen that explains the tool and its promises.
  //  - After: one control row (playlist, one prompt box, one primary button, folded options),
  //    then the set, then the save bar. No sidebar, no duplicated stats.
  //  - Phones get the landing screen with a "open on your computer" card.
  import { onMount } from 'svelte';
  import Tooltip from './lib/components/Tooltip.svelte';
  import Logo from './lib/components/Logo.svelte';
  import Landing from './lib/components/Landing.svelte';
  import PlaylistPicker from './lib/components/PlaylistPicker.svelte';
  import ActionDeck from './lib/components/ActionDeck.svelte';
  import OptionsPanel from './lib/components/OptionsPanel.svelte';
  import DoneModal from './lib/components/DoneModal.svelte';
  import SupporterWall from './lib/components/SupporterWall.svelte';
  import NextTrackPanel from './lib/components/NextTrackPanel.svelte';
  import { SUPPORTERS, SUPPORT_URL, cleanSupporters } from './lib/supporters';
  import { helpText } from './lib/constants/helpText';
  import { t, locale, setLocale, LOCALES, nativeName, type Translate } from './lib/i18n';

  import './app.css';
  import type { Track, ParseResult, Playlist } from './lib/types';
  import { exportRekordboxXml } from './lib/exporter';
  import { calculateEnergyCurve, MAX_SET_TRACKS, type SortAlternatives } from './lib/sequencer';
  import { FEEDBACK_URL } from './lib/links';
  import { getTransitionInsight } from './lib/transitions';
  import { libraryGenres, playedSeconds, type SetPlan, type BuildResult } from './lib/setBuilder';
  import { suggestPrompts } from './lib/promptSuggestions';
  import { saveXml, loadSaveTarget, canSaveInPlace, type SaveMethod } from './lib/saveFile';
  import {
    DEFAULT_PRESET, presetKey, readPreset, writePreset, clearPreset, isDefaultPreset,
    type SequencingMode, type SequencingStrategy
  } from './lib/presets';

  let worker: Worker;

  // State
  let isLoading = false;
  let isSequencing = false;
  let showCappedWarning = false;
  // Errors show in a toast with a "Report a problem" link instead of a browser alert
  let notice: string | null = null;
  function showError(text: string) {
    notice = text;
  }
  let showOnboarding = false;
  let showImport = false;
  let showSuccessModal = false;
  let showSupportModal = false;
  let optionsOpen = false;
  let hasExported = false;
  let lastFileName = '';
  let lastSaveMethod: SaveMethod = 'download';
  let isSaving = false;
  // The file KeyArc saves over (Chrome/Edge), so Rekordbox keeps reading the same path
  let saveTarget: string | null = null;
  const saveInPlace = canSaveInPlace();
  const supporters = cleanSupporters(SUPPORTERS);

  let allTracks: Track[] = [];
  let playlists: Playlist[] = [];
  let originalXmlString: string = '';
  let proposedSequences: number[][] = [];
  let activeSequenceIndex = 0;

  // Set builder ("Build me a set") and next-track picks
  let isBuilding = false;
  let buildResult: BuildResult | null = null;
  let customExportName: string | null = null; // playlist name for a prompt-built set
  let lastBuildReq: { prompt: string; plan: SetPlan; scope: 'library' | 'selection'; seed?: number } | null = null;
  let isNextOpen = false;
  let nextCurrentId: number | null = null;
  let deckPrompt = '';
  // The sorted setlists from before a prompt-built set, so "Back to sorted playlist" is instant
  let sortedSnapshot: { key: string; sequences: number[][]; active: number } | null = null;
  // What Energy boost / Every track would keep, for a Best matches sort that left a lot out
  let sortReqId = 0;
  let lastSort: { tracks: Track[]; options: object; key: string } | null = null;
  let alternatives: (SortAlternatives & { reqId: number }) | null = null;
  $: allGenres = libraryGenres(allTracks);
  // Example prompts made from what's selected, so they fit the person's own music
  $: promptIdeas = suggestPrompts(sourceTracks, allGenres);
  // A big selection is too much to sort into one set (slow, and past 1,000 tracks the list is cut),
  // so the main button builds a set there instead
  const BIG_LIBRARY = 1000;
  $: preferBuild = sourceTracks.length > BIG_LIBRARY;
  $: ideasLabel = selectedPlaylistIds.includes('all') ? $t('deck.ideasLibrary')
    : selectedPlaylistIds.length > 1 ? $t('deck.ideasPlaylists') : $t('deck.ideasPlaylist');

  // Tooltip copy follows the active language
  $: HELP_TEXT = helpText($t);

  // Turn worker error text into a friendly, translated message
  function parseErrorMessage(detail: string): string {
    return /COLLECTION|DJ_PLAYLISTS/.test(detail) ? $t('errors.notRekordbox') : $t('errors.parse', { detail });
  }

  // Hover text for the MOVE column, built here (not in transitions.ts) so it can be translated
  function describeTransition(tr: Translate, prev: Track, curr: Track, insight: ReturnType<typeof getTransitionInsight>): string {
    const keyPart = insight.relationship
      ? `${prev.camelotKey} → ${curr.camelotKey}: ${tr('move.' + insight.relationship)}${insight.relationship === 'ADJACENT' ? ` (${insight.badge})` : ''}`
      : tr('move.keyUnknown');
    const bpmPart = insight.bpmDelta === null || insight.bpmDeltaPct === null
      ? tr('move.bpmUnknown')
      : `${insight.bpmDelta >= 0 ? '+' : ''}${insight.bpmDelta.toFixed(2)} BPM (${insight.bpmDeltaPct >= 0 ? '+' : ''}${insight.bpmDeltaPct.toFixed(1)}%)`;
    return `${keyPart} · ${bpmPart}`;
  }

  $: sequenceIds = proposedSequences[activeSequenceIndex] || [];

  let chartWidth = 800;

  // Config (12.4 presets: remembered per playlist, in this browser only)
  let selectedPlaylistIds: string[] = ['all']; // 'all' is the whole collection
  let sequencingMode: SequencingMode = DEFAULT_PRESET.mode;
  let sequencingTolerance = DEFAULT_PRESET.tolerance;
  let sequencingStrategy: SequencingStrategy = DEFAULT_PRESET.strategy;
  let hasStoredPreset = false;

  // Fast id -> track lookup (collections can hold tens of thousands of tracks)
  $: trackById = new Map(allTracks.map(t => [t.trackId, t]));

  // Presets are keyed by playlist *path*, because playlist ids are regenerated on every XML load.
  function selectionPaths(ids: string[], pls: Playlist[]): string[] {
    if (ids.includes('all')) return ['__all_tracks__'];
    return ids.map(id => pls.find(p => p.id === id)?.name ?? id);
  }

  $: currentPresetKey = presetKey(selectionPaths(selectedPlaylistIds, playlists));

  function loadPreset(key: string) {
    const stored = readPreset(key);
    hasStoredPreset = stored !== null;
    const p = stored ?? DEFAULT_PRESET;
    sequencingMode = p.mode;
    sequencingTolerance = p.tolerance;
    sequencingStrategy = p.strategy;
  }

  $: loadPreset(currentPresetKey);

  function savePreset() {
    hasStoredPreset = writePreset(currentPresetKey, {
      mode: sequencingMode,
      tolerance: Number(sequencingTolerance),
      strategy: sequencingStrategy
    }) || hasStoredPreset;
  }

  function resetPreset() {
    sequencingMode = DEFAULT_PRESET.mode;
    sequencingTolerance = DEFAULT_PRESET.tolerance;
    sequencingStrategy = DEFAULT_PRESET.strategy;
    clearPreset(currentPresetKey);
    hasStoredPreset = false;
  }

  $: isCustomized = hasStoredPreset || !isDefaultPreset({
    mode: sequencingMode,
    tolerance: Number(sequencingTolerance),
    strategy: sequencingStrategy
  });

  // --- Drag and drop reordering ---
  let draggedItemIndex: number | null = null;
  let dragOverIndex: number | null = null;

  const dragGhostImg = new Image();
  dragGhostImg.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="1" height="1"%3E%3C/svg%3E';

  function handleDragStart(e: DragEvent, index: number) {
    draggedItemIndex = index;
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', index.toString());
      e.dataTransfer.setDragImage(dragGhostImg, 0, 0);
    }
  }

  function handleDragEnter(e: DragEvent, index: number) {
    e.preventDefault();
    if (draggedItemIndex !== null && draggedItemIndex !== index) dragOverIndex = index;
  }

  function handleDrop(e: DragEvent, index: number) {
    e.preventDefault();
    if (draggedItemIndex !== null && draggedItemIndex !== index) {
      const currentList = [...proposedSequences[activeSequenceIndex]];
      const [draggedItem] = currentList.splice(draggedItemIndex, 1);
      currentList.splice(index, 0, draggedItem);
      proposedSequences[activeSequenceIndex] = currentList;
      proposedSequences = [...proposedSequences];
    }
    draggedItemIndex = null;
    dragOverIndex = null;
  }

  function handleDragEnd() {
    draggedItemIndex = null;
    dragOverIndex = null;
  }

  let fileInput: HTMLInputElement;

  onMount(() => {
    worker = new Worker(new URL('./lib/worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = handleWorkerMessage;
    loadSaveTarget().then(name => (saveTarget = name));
    return () => worker.terminate();
  });

  function handleWorkerMessage(e: MessageEvent) {
    const { type, payload } = e.data;

    if (type === 'PARSE_SUCCESS') {
      const result = payload as ParseResult;
      if (!result.tracks?.length) {
        // Parsed, but nothing to work with: say so instead of staying on the landing page
        showError($t('errors.noTracks'));
        isLoading = false;
        return;
      }
      allTracks = result.tracks;
      playlists = result.playlists || [];
      // Start on the first playlist that has tracks, else the whole library
      const first = playlists.find(p => p.trackIds.length > 1);
      selectedPlaylistIds = first ? [first.id] : ['all'];
      isLoading = false;
    } else if (type === 'PARSE_ERROR') {
      showError(parseErrorMessage(String(payload)));
      isLoading = false;
    } else if (type === 'SEQUENCE_SUCCESS') {
      const { sequences, wasCapped } = payload;
      proposedSequences = sequences;
      activeSequenceIndex = 0;
      isSequencing = false;
      // Left a lot out? Ask the worker what the other settings would keep (shown as offers).
      if (lastSort && (lastSort.options as { strategy?: string }).strategy === 'pure') {
        const total = lastSort.tracks.length;
        const kept = sequences[0]?.length ?? 0;
        if (total > 0 && total - kept > total * 0.2) {
          worker.postMessage({ type: 'ALTERNATIVES', payload: { tracks: lastSort.tracks, options: lastSort.options, reqId: sortReqId } });
        }
      }
      if (wasCapped) {
        showCappedWarning = true;
        setTimeout(() => { showCappedWarning = false; }, 6000);
      }
    } else if (type === 'BUILD_SET_SUCCESS') {
      const res = payload as BuildResult;
      buildResult = res;
      isBuilding = false;
      if (res.trackIds.length > 0) {
        proposedSequences = [res.trackIds];
        activeSequenceIndex = 0;
      }
    } else if (type === 'ALTERNATIVES_SUCCESS') {
      if (payload.reqId === sortReqId) alternatives = payload;
    } else if (type === 'BUILD_SET_ERROR') {
      showError($t('errors.sequence', { detail: String(payload) }));
      isBuilding = false;
    } else if (type === 'SEQUENCE_ERROR') {
      showError($t('errors.sequence', { detail: String(payload) }));
      isSequencing = false;
    }
  }

  function loadFile(file: File) {
    isLoading = true;
    notice = null;
    alternatives = null;
    lastSort = null;
    allTracks = [];
    playlists = [];
    proposedSequences = [];
    activeSequenceIndex = 0;
    buildResult = null;
    customExportName = null;
    lastBuildReq = null;
    sortedSnapshot = null;
    deckPrompt = '';
    nextCurrentId = null;
    isNextOpen = false;
    hasExported = false;

    const reader = new FileReader();
    reader.onload = (event) => {
      const xmlString = event.target?.result as string;
      originalXmlString = xmlString;
      worker.postMessage({ type: 'PARSE_XML', payload: xmlString });
    };
    reader.readAsText(file);
  }

  function handleGenerateSequence() {
    if (allTracks.length === 0) return;
    const targetTracks = sourceTracks;
    if (targetTracks.length === 0) {
      showError($t('errors.emptyPlaylist'));
      return;
    }

    isSequencing = true;
    buildResult = null;
    customExportName = null;
    lastBuildReq = null;
    notice = null;
    alternatives = null;
    sortReqId++;
    const options = {
      bpmTolerancePercent: Number(sequencingTolerance) || 0,
      mode: sequencingMode,
      strategy: sequencingStrategy
    };
    lastSort = { tracks: targetTracks, options, key: currentPresetKey };
    worker.postMessage({ type: 'SEQUENCE', payload: { tracks: targetTracks, options } });
  }

  function handleBuildSet(req: { prompt: string; plan: SetPlan; scope: 'library' | 'selection'; seed?: number }) {
    const pool = req.scope === 'selection' ? sourceTracks : allTracks;
    if (pool.length === 0) return;
    if (!lastBuildReq && proposedSequences.length > 0) {
      sortedSnapshot = { key: sortKey, sequences: proposedSequences.map(q => [...q]), active: activeSequenceIndex };
    }
    isBuilding = true;
    lastBuildReq = req;
    customExportName = `Set - ${req.prompt.length > 60 ? req.prompt.slice(0, 57) + '...' : req.prompt}`;
    worker.postMessage({
      type: 'BUILD_SET',
      payload: {
        tracks: pool,
        plan: req.plan,
        options: { mode: sequencingMode, bpmTolerancePercent: Number(sequencingTolerance) || 0, seed: req.seed }
      }
    });
  }

  // Same playlist and options as when it was sorted? Then the old result (with any edits) still holds.
  $: sortKey = `${currentPresetKey}|${sequencingMode}|${sequencingTolerance}|${sequencingStrategy}`;
  $: canGoBack = !!lastBuildReq && (sortedSnapshot?.key === sortKey || !preferBuild);

  function backToSorted() {
    deckPrompt = '';
    buildResult = null;
    customExportName = null;
    lastBuildReq = null;
    if (sortedSnapshot && sortedSnapshot.key === sortKey) {
      proposedSequences = sortedSnapshot.sequences.map(q => [...q]);
      activeSequenceIndex = Math.min(sortedSnapshot.active, proposedSequences.length - 1);
    } else {
      handleGenerateSequence();
    }
  }

  function buildAnother() {
    if (!lastBuildReq) return;
    handleBuildSet({ ...lastBuildReq, seed: (lastBuildReq.seed ?? 0) + 1 });
  }

  function openNext(trackId: number | null = null) {
    if (trackId !== null) nextCurrentId = trackId;
    isNextOpen = true;
  }

  // Add a picked follow-up to the set right after the track it follows (or start a new set)
  function addToSet(afterId: number, id: number) {
    const current = proposedSequences[activeSequenceIndex];
    if (!current || current.length === 0) {
      proposedSequences = [[afterId, id]];
      activeSequenceIndex = 0;
      customExportName = customExportName ?? 'Set';
      return;
    }
    const list = current.filter(x => x !== id);
    const at = list.indexOf(afterId);
    if (at === -1) list.push(id);
    else list.splice(at + 1, 0, id);
    proposedSequences[activeSequenceIndex] = list;
    proposedSequences = [...proposedSequences];
  }

  function removeFromSet(index: number) {
    const list = [...(proposedSequences[activeSequenceIndex] ?? [])];
    list.splice(index, 1);
    proposedSequences[activeSequenceIndex] = list;
    proposedSequences = [...proposedSequences];
  }

  async function handleExport(exportAll: boolean, chooseNew = false) {
    if (!originalXmlString || proposedSequences.length === 0 || isSaving) return;

    let sourceName = 'Sequence';
    if (customExportName) {
      sourceName = customExportName;
    } else if (!selectedPlaylistIds.includes('all') && selectedPlaylistIds.length === 1) {
      const pl = playlists.find(p => p.id === selectedPlaylistIds[0]);
      if (pl) {
        const parts = pl.name.split(' / ');
        sourceName = parts[parts.length - 1];
      }
    } else if (!selectedPlaylistIds.includes('all')) {
      sourceName = 'Mix';
    }

    const sequencesToExport = exportAll ? proposedSequences : [proposedSequences[activeSequenceIndex]];

    isSaving = true;
    try {
      // Same file name every time (and the same file on Chrome/Edge), so Rekordbox's
      // xml path never has to be changed again. See saveFile.ts.
      const res = await saveXml(() => exportRekordboxXml(originalXmlString, sequencesToExport, sourceName), { chooseNew });
      if (res.method === 'cancelled') return;
      lastFileName = res.fileName;
      lastSaveMethod = res.method;
      if (res.method !== 'download') saveTarget = res.fileName;
      hasExported = true;
      showSuccessModal = true;
    } catch (err: any) {
      showError($t('errors.export', { detail: err?.message ?? String(err) }));
    } finally {
      isSaving = false;
    }
  }

  $: previewTracks = sequenceIds
    .map(id => trackById.get(id))
    .filter(Boolean)
    .slice(0, MAX_SET_TRACKS) as Track[];

  $: energyScores = previewTracks.length > 0 ? calculateEnergyCurve(previewTracks) : [];

  // Average over tracks with a known BPM only (unknown BPM is stored as 0)
  $: avgBpm = (() => {
    const known = previewTracks.filter(t => t.bpm > 0);
    return known.length > 0 ? (known.reduce((sum, t) => sum + t.bpm, 0) / known.length).toFixed(1) : '0';
  })();

  // Mixed set length: DJs play roughly two thirds of each track (same rule the set builder uses)
  $: setLength = (() => {
    if (previewTracks.length === 0) return '';
    const min = Math.round(previewTracks.reduce((s, t) => s + playedSeconds(t), 0) / 60);
    return '≈ ' + (min >= 60 ? $t('summary.length', { h: Math.floor(min / 60), m: min % 60 }) : $t('builder.minutes', { count: min }));
  })();

  $: sourceTracks = (() => {
    if (selectedPlaylistIds.includes('all')) return allTracks;
    const selectedTrackIds = new Set<number>();
    for (const pid of selectedPlaylistIds) {
      const pl = playlists.find(p => p.id === pid);
      if (pl) for (const tid of pl.trackIds) selectedTrackIds.add(tid);
    }
    return allTracks.filter(t => selectedTrackIds.has(t.trackId));
  })();

  $: unmatchedSourceCount = sourceTracks.filter(t => !t.camelotKey || t.bpm === 0).length;

  // Tracks from the playlist that aren't in this setlist: never drop them silently.
  // (Best matches leaves out what doesn't fit smoothly; removed rows land here too.)
  // Not for prompt-built sets: those pick a few tracks out of many on purpose.
  $: leftOut = (() => {
    if (lastBuildReq || sequenceIds.length === 0) return [] as Track[];
    const inSet = new Set(sequenceIds);
    const out = sourceTracks.filter(t => !inSet.has(t.trackId));
    // Tracks with no key or BPM come first: they need analysing in Rekordbox, which the DJ
    // can fix, and they'd otherwise hide past the first 200 shown.
    const noData = (t: Track) => !t.camelotKey || !(t.bpm > 0);
    return [...out.filter(noData), ...out.filter(t => !noData(t))];
  })();
  const LEFT_OUT_SHOWN = 200;
  let leftOutOpen = false;
  let leftOutEl: HTMLElement;

  function addAtEnd(ids: number[]) {
    const list = [...(proposedSequences[activeSequenceIndex] ?? [])];
    const have = new Set(list);
    for (const id of ids) if (!have.has(id)) list.push(id);
    proposedSequences[activeSequenceIndex] = list;
    proposedSequences = [...proposedSequences];
  }

  // One-click offers when Best matches left a lot out ("Keep 114 with Energy boost").
  // Measured on the first (longest) setlist, so the banner says the same on every tab:
  // Setlist 3 holding 15 tracks doesn't mean 721 tracks "didn't fit".
  $: offers = (() => {
    if (!alternatives || alternatives.reqId !== sortReqId || !lastSort || lastSort.key !== currentPresetKey) return null;
    if (lastBuildReq || sequenceIds.length === 0) return null;
    const total = sourceTracks.length;
    const kept = proposedSequences[0]?.length ?? 0;
    if (total - kept <= total * 0.2) return null;
    const boost = alternatives.boost !== undefined && alternatives.boost >= kept + Math.max(3, total * 0.05) ? alternatives.boost : null;
    const every = alternatives.every.kept > kept ? alternatives.every : null;
    return boost || every ? { leftOut: total - kept, boost, every } : null;
  })();

  function useAlternative(kind: 'boost' | 'every') {
    if (kind === 'boost') sequencingMode = 'club';
    else sequencingStrategy = 'forced';
    savePreset();
    handleGenerateSequence();
  }

  // What tells the setlists apart: where each one starts (key and BPM). Their BPM ranges
  // overlap almost completely, so the start is the part that actually differs.
  $: setlistInfo = proposedSequences.map(seq => {
    const tracks = seq.map(id => trackById.get(id)).filter(Boolean) as Track[];
    const first = tracks.find(t => t.camelotKey && t.bpm > 0) ?? tracks[0];
    return { key: first?.camelotKey ?? '--', bpm: first && first.bpm > 0 ? Math.round(first.bpm) : '--' };
  });

  let saveButton: HTMLButtonElement;

  function showLeftOut() {
    leftOutOpen = true;
    requestAnimationFrame(() => leftOutEl?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  // 12.1 Transition insights for each row (index 0 = set start)
  $: transitions = previewTracks.map((tr, i) => {
    if (i === 0) return null;
    const insight = getTransitionInsight(previewTracks[i - 1], tr);
    return { ...insight, description: describeTransition($t, previewTracks[i - 1], tr, insight) };
  });

  // 12.2 Notable BPM changes: bigger than the current tolerance (min 3%) get a marker on the curve
  $: notableBpmThreshold = Math.max(3, Number(sequencingTolerance) || 0);

  let hoverEnergyIndex: number | null = null;
  function handleCurveHover(e: MouseEvent, drawWidth: number, count: number) {
    const rect = (e.currentTarget as SVGElement).getBoundingClientRect();
    const x = e.clientX - rect.left - 24;
    const idx = Math.round((x / Math.max(1, drawWidth)) * (count - 1));
    hoverEnergyIndex = Math.min(count - 1, Math.max(0, idx));
  }

  $: uniqueKeyCount = new Set(previewTracks.map(t => t.camelotKey).filter(Boolean)).size;

  function getCamelotColor(key: string | null) {
    if (!key) return 'var(--color-ink-500)';
    return `var(--color-camelot-${parseInt(key, 10)})`;
  }

  $: currentPlaylistName = selectedPlaylistIds.includes('all')
    ? $t('sidebar.allTracks')
    : selectedPlaylistIds.length === 1
      ? (playlists.find(p => p.id === selectedPlaylistIds[0])?.name.split(' / ').pop() || $t('sidebar.unknownPlaylist'))
      : $t('sidebar.playlistsSelected', { count: selectedPlaylistIds.length });

  $: sortLabel = selectedPlaylistIds.includes('all')
    ? $t('deck.sortAll')
    : selectedPlaylistIds.length > 1 ? $t('deck.sortMany') : $t('deck.sort');

  $: setTitle = lastBuildReq ? lastBuildReq.prompt : currentPlaylistName;

  // Where the user is in the three-step journey (shown in the header)
  $: step = allTracks.length === 0 ? 0 : proposedSequences.length === 0 ? 1 : 2;
  $: stepsDone = [allTracks.length > 0, proposedSequences.length > 0, hasExported];
</script>

<svelte:window on:keydown={(e) => {
  // Ctrl/Cmd+S saves the set (same as the main save button)
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 's' && proposedSequences.length > 0 && allTracks.length > 0) {
    e.preventDefault();
    if (!showSuccessModal) handleExport(proposedSequences.length > 1);
    return;
  }
  if (e.key !== 'Escape') return;
  if (notice) notice = null;
  else if (showSupportModal) showSupportModal = false;
  else if (showSuccessModal) showSuccessModal = false;
  else if (showImport) showImport = false;
  else if (showOnboarding) showOnboarding = false;
  else if (optionsOpen) optionsOpen = false;
}} />

{#snippet modalShell(title: string, onClose: () => void, body: import('svelte').Snippet)}
  <div class="fixed inset-0 z-[999999] bg-ink-0/75 backdrop-blur-md flex items-center justify-center p-4" role="presentation" on:click|self={onClose}>
    <div class="relative w-full max-w-[460px] max-h-[calc(100vh-2rem)] overflow-y-auto hw-scrollbar rounded-2xl border border-ink-300 bg-ink-100 shadow-[0_32px_80px_rgba(0,0,0,0.55)] animate-modal-pop p-6" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" class="absolute top-3 end-3 w-8 h-8 rounded-lg flex items-center justify-center text-ink-600 hover:text-white hover:bg-white/5" aria-label={$t('common.close')} on:click={onClose}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
      </button>
      <h2 class="text-[20px] font-display font-bold text-white pe-8">{title}</h2>
      {@render body()}
    </div>
  </div>
{/snippet}

{#snippet numberedSteps(steps: { title?: string; body: string }[])}
  <ol class="mt-5 flex flex-col gap-4">
    {#each steps as s, i}
      <li class="flex gap-3">
        <span class="w-6 h-6 rounded-full bg-ink-300 text-white font-display font-bold text-[12px] flex items-center justify-center flex-shrink-0 mt-0.5">{i + 1}</span>
        <div class="min-w-0">
          {#if s.title}<div class="text-[14px] font-semibold text-white">{$t(s.title)}</div>{/if}
          <div class="text-[14px] text-ink-800 leading-relaxed rich">{@html $t(s.body)}</div>
        </div>
      </li>
    {/each}
  </ol>
{/snippet}

{#snippet nextPanel()}
  {#if isNextOpen}
    <NextTrackPanel
      library={allTracks}
      {trackById}
      bind:currentId={nextCurrentId}
      setIds={sequenceIds}
      mode={sequencingMode}
      tolerance={sequencingTolerance}
      onClose={() => (isNextOpen = false)}
      onAdd={addToSet}
    />
  {/if}
{/snippet}

<div class="h-dvh w-screen flex flex-col bg-ink-0 text-ink-900 overflow-hidden font-sans">

  <!-- TOP BAR: brand, where you are, language, support. Nothing else. -->
  <header class="h-14 flex-shrink-0 bg-ink-50 border-b border-ink-200 px-4 sm:px-6 flex items-center gap-4 relative z-30">
    <Logo size={26} />

    <ol class="hidden lg:flex items-center gap-1 mx-auto" aria-label={$t('steps.label')}>
      {#each ['steps.load', 'steps.make', 'steps.save'] as key, i}
        {#if i > 0}<span class="w-6 h-px bg-ink-400 mx-1" aria-hidden="true"></span>{/if}
        <li class="flex items-center gap-2 px-2 py-1 rounded-full text-[12px] font-semibold {step === i ? 'text-white' : stepsDone[i] ? 'text-ink-800' : 'text-ink-600'}" aria-current={step === i ? 'step' : undefined}>
          <span class="w-5 h-5 rounded-full flex items-center justify-center text-[11px] {stepsDone[i] ? 'bg-brand-accent/20 text-brand-accent-hover' : step === i ? 'bg-brand-accent-deep text-white' : 'bg-ink-200 text-ink-600'}">
            {#if stepsDone[i]}
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
            {:else}{i + 1}{/if}
          </span>
          {$t(key)}
        </li>
      {/each}
    </ol>

    <div class="ms-auto lg:ms-0 flex items-center gap-1.5 sm:gap-2">
      <label class="relative flex items-center gap-1.5 h-9 px-2.5 rounded-lg text-ink-700 hover:text-white hover:bg-ink-150 focus-within:bg-ink-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-accent/70 transition-colors cursor-pointer" title={$t('header.language')}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="flex-shrink-0" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>
        <select class="bg-transparent text-[13px] font-medium outline-none cursor-pointer appearance-none max-w-[96px] sm:max-w-[120px]" aria-label={$t('header.language')} value={$locale} on:change={(e) => setLocale(e.currentTarget.value)}>
          {#each LOCALES as code}
            <option value={code} class="bg-ink-100 text-ink-900">{nativeName(code)}</option>
          {/each}
        </select>
      </label>

      <button type="button" data-support on:click={() => showSupportModal = true} aria-label={$t('header.support')} title={$t('header.support')} class="h-9 px-2.5 sm:px-3 rounded-lg flex items-center gap-2 text-[13px] font-medium text-ink-800 hover:text-white hover:bg-ink-150 transition-colors">
        <span aria-hidden="true">☕</span>
        <span class="hidden lg:inline">{$t('header.support')}</span>
      </button>
    </div>
  </header>

  {#if allTracks.length === 0}
    <main class="flex-1 min-h-0">
      <Landing {isLoading} onFile={loadFile} onHelp={() => showOnboarding = true} onSupport={() => showSupportModal = true} />
    </main>
  {:else}
    <main class="flex-1 min-h-0 flex flex-col relative">

      <!-- CONTROL ROW: what to use, one box, one button, options folded away -->
      <div class="flex-shrink-0 bg-ink-50 border-b border-ink-200 px-4 lg:px-6 pt-3 pb-2 flex flex-wrap items-center gap-x-2 gap-y-2 relative z-20">
        <PlaylistPicker {playlists} bind:selectedIds={selectedPlaylistIds} totalTracks={allTracks.length} selectionCount={sourceTracks.length} label={currentPlaylistName} />
        <input type="file" accept=".xml,text/xml,application/xml" class="hidden" bind:this={fileInput} on:change={(e) => { const f = e.currentTarget.files?.[0]; if (f) loadFile(f); e.currentTarget.value = ''; }} />
        <button type="button" class="hw-button h-11 w-11 px-0 flex-shrink-0" title={$t('sidebar.loadNew')} aria-label={$t('sidebar.loadNew')} on:click={() => fileInput.click()}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
        </button>
        <div class="w-px h-7 bg-ink-300 mx-1 hidden md:block" aria-hidden="true"></div>
        <ActionDeck
          genres={allGenres}
          hasSelection={!selectedPlaylistIds.includes('all')}
          selectionLabel={currentPlaylistName}
          ideas={promptIdeas}
          ideasLabel={ideasLabel}
          {preferBuild}
          trackCount={sourceTracks.length}
          bind:prompt={deckPrompt}
          result={buildResult}
          busy={isSequencing || isBuilding}
          {sortLabel}
          customized={isCustomized}
          bind:optionsOpen
          onSort={handleGenerateSequence}
          onBuild={handleBuildSet}
        />
        {#if optionsOpen}
          <OptionsPanel
            bind:strategy={sequencingStrategy}
            bind:mode={sequencingMode}
            bind:tolerance={sequencingTolerance}
            {hasStoredPreset}
            customized={isCustomized}
            help={HELP_TEXT}
            onChange={savePreset}
            onReset={resetPreset}
            onClose={() => optionsOpen = false}
          />
        {/if}
      </div>

      {#if previewTracks.length === 0}
        <!-- Loaded, nothing made yet: say what to do next -->
        <div class="flex-1 min-h-0 relative overflow-y-auto flex items-center justify-center p-8">
          <div class="max-w-[520px] text-center flex flex-col items-center">
            <span class="w-12 h-12 rounded-full bg-emerald-500/12 ring-1 ring-emerald-400/30 flex items-center justify-center" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="text-emerald-300"><polyline points="20 6 9 17 4 12"/></svg>
            </span>
            <h2 class="mt-4 text-[20px] font-display font-bold text-white">{$t('ready.title', { tracks: allTracks.length.toLocaleString(), playlists: playlists.length })}</h2>
            <p class="mt-2 text-[15px] text-ink-800 leading-relaxed">{$t('ready.body')}</p>
            {#if unmatchedSourceCount > 0}
              <p class="mt-3 text-[13px] text-amber-300/90">{$t('ready.unmatched', { count: unmatchedSourceCount })}</p>
            {/if}
            <button type="button" class="mt-6 text-[13px] font-semibold text-brand-accent-hover hover:text-white underline underline-offset-4 decoration-brand-accent/40" on:click={() => openNext(null)}>{$t('ready.next')} →</button>
          </div>
          {@render nextPanel()}
        </div>
      {:else}
        <!-- SET SUMMARY: one line of numbers, the two follow-up actions -->
        <div class="flex-shrink-0 px-4 lg:px-6 h-12 flex items-center gap-3 border-b border-ink-200 bg-ink-0">
          {#if proposedSequences.length > 1}
            <div class="inline-flex rounded-lg border border-ink-300 bg-ink-100 p-0.5 flex-shrink-0" role="tablist">
              {#each proposedSequences as seq, i}
                <button type="button" role="tab" aria-selected={activeSequenceIndex === i} class="px-3 h-7 rounded-md text-[12px] font-semibold whitespace-nowrap {activeSequenceIndex === i ? 'bg-ink-300 text-white' : 'text-ink-700 hover:text-white'}" on:click={() => activeSequenceIndex = i}>
                  {$t('preview.setlist', { n: i + 1 })} <span class="font-mono text-ink-600 ms-1">{seq.length}</span>
                  {#if setlistInfo[i]}<span class="hidden xl:inline font-mono text-[11px] font-normal text-ink-600 ms-1.5" title={$t('preview.setlistHint', setlistInfo[i])} dir="ltr">{setlistInfo[i].key} · {setlistInfo[i].bpm}</span>{/if}
                </button>
              {/each}
            </div>
            <Tooltip text={HELP_TEXT.STRATEGY} position="bottom" />
          {:else}
            <h2 class="text-[15px] font-semibold text-white truncate max-w-[40%]" title={setTitle}>{setTitle}</h2>
          {/if}
          <p class="text-[13px] text-ink-700 truncate min-w-0">
            {#if lastBuildReq}
              {$t('deck.count', { count: previewTracks.length })}
            {:else}
              {$t('summary.of', { used: sequenceIds.length, total: sourceTracks.length })}
              {#if leftOut.length}
                <button type="button" class="ms-1 text-amber-300/90 hover:text-amber-200 underline underline-offset-2 decoration-amber-400/40" on:click={showLeftOut}>{$t('leftout.link', { count: leftOut.length })}</button>
              {/if}
            {/if}
            {#if setLength}<span class="text-ink-500 mx-1">·</span><span title={$t('summary.lengthHint')}>{setLength}</span>{/if}
            <span class="text-ink-500 mx-1">·</span>{$t('summary.avgBpm', { bpm: avgBpm })}
            <span class="text-ink-500 mx-1">·</span>{uniqueKeyCount} {$t('preview.keys')}
          </p>
          <div class="ms-auto flex items-center gap-2 flex-shrink-0">
            {#if canGoBack}
              <button type="button" class="hw-button h-9 px-3" title={$t('builder.backToSortHint', { name: currentPlaylistName })} disabled={isBuilding || isSequencing} on:click={backToSorted}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" class="rtl:-scale-x-100" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>
                <span class="hidden md:inline">{$t('builder.backToSort')}</span>
              </button>
            {/if}
            {#if lastBuildReq}
              <button type="button" class="hw-button h-9 px-3" title={$t('builder.anotherHint')} disabled={isBuilding} on:click={buildAnother}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>
                <span class="hidden xl:inline">{$t('builder.another')}</span>
              </button>
            {/if}
            <button type="button" class="hw-button h-9 px-3 {isNextOpen ? 'border-brand-accent/60 text-white bg-ink-200' : ''}" aria-pressed={isNextOpen} on:click={() => (isNextOpen ? (isNextOpen = false) : openNext(nextCurrentId ?? previewTracks[0]?.trackId ?? null))}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="text-brand-accent-hover" aria-hidden="true"><path d="m6 17 5-5-5-5"/><path d="m13 17 5-5-5-5"/></svg>
              {$t('next.open')}
            </button>
          </div>
        </div>

        {#if offers}
          <!-- Best matches left a lot out: show what the other settings would keep, one click each -->
          <div class="flex-shrink-0 px-4 lg:px-6 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-amber-500/25 bg-amber-500/[0.06]" role="region" aria-label={$t('alt.lead', { count: offers.leftOut })}>
            <p class="text-[13px] text-amber-100/90 flex items-center gap-1.5 min-w-0">
              <span class="text-amber-300" aria-hidden="true">⚠</span>
              {$t('alt.lead', { count: offers.leftOut })}
              <Tooltip text={$t('alt.hint')} position="bottom" />
            </p>
            <div class="flex flex-wrap items-center gap-2 ms-auto">
              {#if offers.boost}
                <button type="button" class="hw-button h-9 px-3 border-brand-accent/50 hover:border-brand-accent" disabled={isSequencing} on:click={() => useAlternative('boost')}>{$t('alt.boost', { count: offers.boost })}</button>
              {/if}
              {#if offers.every}
                <button type="button" class="hw-button h-9 px-3" disabled={isSequencing} on:click={() => useAlternative('every')}>{$t('alt.every', { count: offers.every.kept, clashes: offers.every.clashes })}</button>
              {/if}
            </div>
          </div>
        {/if}

        <!-- 12.2 Mini energy curve -->
        {#if energyScores.length > 1}
          {@const drawWidth = chartWidth - 48}
          {@const points = energyScores.map((score, i) => `${(i / Math.max(1, energyScores.length - 1)) * drawWidth},${38 - (score / 100) * 32}`).join(' ')}
          <div class="h-11 bg-ink-0 border-b border-ink-200 flex-shrink-0 relative overflow-hidden" dir="ltr" bind:clientWidth={chartWidth}>
            <div class="absolute top-1.5 end-2 z-20"><Tooltip text={HELP_TEXT.ENERGY_CURVE} position="left" /></div>
            {#if hoverEnergyIndex !== null && previewTracks[hoverEnergyIndex]}
              {@const ht = previewTracks[hoverEnergyIndex]}
              <div class="absolute top-1/2 -translate-y-1/2 left-8 z-20 pointer-events-none bg-ink-150/95 border border-ink-400 rounded-md px-2 py-0.5 font-mono text-[11px] text-ink-850 max-w-[60%] truncate">
                <span class="text-white font-bold">#{hoverEnergyIndex + 1}</span>
                · {ht.camelotKey ?? '--'} · {ht.bpm > 0 ? ht.bpm.toFixed(1) : '--'} BPM
                · <span class="text-brand-accent-hover">{$t('preview.energy', { value: Math.round(energyScores[hoverEnergyIndex]) })}</span>
              </div>
            {/if}
            <svg width="100%" height="100%" class="absolute inset-0 overflow-visible px-6">
              <defs>
                <linearGradient id="curveGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="var(--color-brand-accent)" stop-opacity="0.28"/>
                  <stop offset="100%" stop-color="var(--color-brand-accent)" stop-opacity="0"/>
                </linearGradient>
              </defs>
              <polygon points="{points} {drawWidth},44 0,44" fill="url(#curveGradient)" />
              <polyline points={points} fill="none" stroke="var(--color-brand-accent)" stroke-width="1.75" stroke-linejoin="round" />
              {#each transitions as tr, i}
                {#if tr}
                  {@const cx = (i / (energyScores.length - 1)) * drawWidth}
                  {@const cy = 38 - (energyScores[i] / 100) * 32}
                  {#if tr.relationship === 'PLUS_2'}
                    <circle {cx} {cy} r="3" fill="var(--color-brand-accent-hover)" />
                  {:else if tr.relationship === 'PLUS_7'}
                    <circle {cx} {cy} r="3.5" fill="#f59e0b" />
                  {:else if tr.bpmDeltaPct !== null && Math.abs(tr.bpmDeltaPct) > notableBpmThreshold}
                    <line x1={cx} x2={cx} y1="2" y2="42" stroke="#f59e0b" stroke-opacity="0.5" stroke-width="1" stroke-dasharray="2 2" />
                  {/if}
                {/if}
              {/each}
              {#if hoverEnergyIndex !== null && previewTracks[hoverEnergyIndex]}
                {@const hx = (hoverEnergyIndex / Math.max(1, energyScores.length - 1)) * drawWidth}
                <line x1={hx} x2={hx} y1="0" y2="44" stroke="#fff" stroke-opacity="0.25" stroke-width="1" />
                <circle cx={hx} cy={38 - (energyScores[hoverEnergyIndex] / 100) * 32} r="2.5" fill="#fff" />
              {/if}
              <rect x="-24" y="0" width={chartWidth} height="44" fill="transparent" role="presentation"
                on:mousemove={(e) => handleCurveHover(e, drawWidth, energyScores.length)}
                on:mouseleave={() => hoverEnergyIndex = null} />
            </svg>
          </div>
        {/if}

        <!-- THE SET -->
        <div class="flex-1 flex flex-col min-h-0 relative">
          <div class="grid grid-cols-[52px_64px_104px_64px_minmax(0,3fr)_minmax(0,2fr)_36px] gap-3 px-4 lg:px-6 h-9 items-center bg-ink-0 border-b border-ink-200 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-600 flex-shrink-0">
            <div class="text-center">#</div>
            <div>{$t('table.key')}</div>
            <div class="text-end">{$t('table.bpm')}</div>
            <div class="text-center flex items-center justify-center gap-1">{$t('table.move')} <Tooltip text={HELP_TEXT.MOVE_COLUMN} position="bottom" /></div>
            <div>{$t('table.title')}</div>
            <div>{$t('table.artist')}</div>
            <div></div>
          </div>

          <!-- Keyboard users skip the rows (two stops each) and go straight to saving -->
          <button type="button" class="sr-only focus:not-sr-only focus:!absolute focus:top-10 focus:start-4 focus:z-30 focus:inline-flex focus:items-center focus:h-9 focus:px-3 focus:rounded-lg focus:border focus:border-brand-accent focus:bg-ink-150 focus:text-[13px] focus:font-semibold focus:text-white" on:click={() => saveButton?.focus()}>{$t('table.skipToSave')}</button>
          <div class="flex-1 overflow-y-auto overflow-x-hidden hw-scrollbar bg-ink-0" role="list">
            {#each previewTracks as track, i (track.trackId)}
              {@const insight = transitions[i]}
              {@const move = insight ? insight.relationship : null}
              <div role="listitem" class="grid grid-cols-[52px_64px_104px_64px_minmax(0,3fr)_minmax(0,2fr)_36px] gap-3 px-4 lg:px-6 h-11 items-center border-b border-ink-150 hover:bg-ink-100 group select-none cursor-grab active:cursor-grabbing {draggedItemIndex === i ? 'opacity-40' : ''}"
                   draggable="true"
                   on:dragstart={(e) => handleDragStart(e, i)}
                   on:dragend={handleDragEnd}
                   on:dragenter={(e) => handleDragEnter(e, i)}
                   on:dragover|preventDefault
                   on:drop={(e) => handleDrop(e, i)}
                   class:shadow-[inset_0_2px_0_var(--color-brand-accent)]={dragOverIndex === i && draggedItemIndex !== null && draggedItemIndex > i}
                   class:shadow-[inset_0_-2px_0_var(--color-brand-accent)]={dragOverIndex === i && draggedItemIndex !== null && draggedItemIndex < i}
              >
                <div class="text-center text-ink-600 font-mono text-[13px] flex items-center justify-center gap-1">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" class="opacity-0 group-hover:opacity-60 transition-opacity" aria-hidden="true"><circle cx="9" cy="5" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="9" cy="19" r="2"/><circle cx="15" cy="5" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="15" cy="19" r="2"/></svg>
                  <span class="{draggedItemIndex !== null ? 'pointer-events-none' : ''}">{i + 1}</span>
                </div>

                <div>
                  <span class="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md font-display font-bold text-[12px] min-w-[38px] border" style="color: {getCamelotColor(track.camelotKey)}; border-color: color-mix(in srgb, {getCamelotColor(track.camelotKey)} 35%, transparent); background: color-mix(in srgb, {getCamelotColor(track.camelotKey)} 9%, transparent);">
                    {track.camelotKey ?? '--'}
                  </span>
                </div>

                <div class="text-end flex items-center justify-end gap-1.5" dir="ltr">
                  {#if insight && insight.bpmDeltaPct !== null && Math.abs(insight.bpmDeltaPct) >= 0.1}
                    {@const d = insight.bpmDeltaPct}
                    <span title={$t('table.bpmFromPrevious', { delta: `${insight.bpmDelta! >= 0 ? '+' : ''}${insight.bpmDelta!.toFixed(2)}` })} class="font-mono text-[10px] px-1 rounded {Math.abs(d) <= 4 ? 'text-ink-600' : 'text-amber-300 bg-amber-500/10'}">
                      {d > 0 ? '+' : ''}{d.toFixed(1)}%
                    </span>
                  {/if}
                  <span class="font-mono text-ink-900 font-semibold text-[14px] tabular-nums">{track.bpm > 0 ? track.bpm.toFixed(1) : '--'}</span>
                </div>

                <div class="text-center" dir="ltr">
                  {#if !insight}
                    <span class="text-[11px] font-semibold text-ink-600" title={$t('table.setStart')}>{$t('table.startBadge')}</span>
                  {:else if !move}
                    <span class="text-ink-600 text-[12px]" title={insight.description}>--</span>
                  {:else if move === 'SAME'}
                    <span class="move-badge text-ink-800 border-ink-400" title={insight.description}>=</span>
                  {:else if move === 'RELATIVE'}
                    <span class="move-badge text-sky-300 border-sky-500/40 bg-sky-500/10" title={insight.description}>A/B</span>
                  {:else if move === 'ADJACENT'}
                    <span class="move-badge text-ink-900 border-ink-400 bg-ink-200" title={insight.description}>{insight.badge}</span>
                  {:else if move === 'PLUS_2'}
                    <span class="move-badge text-brand-accent-hover border-brand-accent/50 bg-brand-accent/15" title={insight.description}>+2</span>
                  {:else if move === 'PLUS_7'}
                    <span class="move-badge text-amber-300 border-amber-400/50 bg-amber-500/15" title={insight.description}>+7</span>
                  {:else}
                    <span class="move-badge text-red-400 border-red-500/50 bg-red-500/10" title={insight.description}>{$t('table.clashBadge')}</span>
                  {/if}
                </div>

                <div class="flex items-center gap-2 min-w-0">
                  <span class="text-white text-[14px] font-medium truncate" title={track.name}>{track.name}</span>
                  <button type="button" class="flex-shrink-0 opacity-40 group-hover:opacity-100 focus:opacity-100 w-6 h-6 rounded-md text-brand-accent-hover hover:bg-brand-accent/20 hover:text-white flex items-center justify-center transition-opacity" title={$t('next.rowHint')} aria-label={$t('next.rowHint')} on:click|stopPropagation={() => openNext(track.trackId)}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="m6 17 5-5-5-5"/><path d="m13 17 5-5-5-5"/></svg>
                  </button>
                </div>

                <div class="text-ink-700 text-[13px] truncate" title={track.artist}>{track.artist}</div>

                <button type="button" class="opacity-0 group-hover:opacity-100 focus:opacity-100 w-7 h-7 rounded-md text-ink-600 hover:text-red-300 hover:bg-red-500/10 flex items-center justify-center transition-opacity" title={$t('table.remove')} aria-label={$t('table.remove')} on:click|stopPropagation={() => removeFromSet(i)}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
                </button>
              </div>
            {/each}

            {#if leftOut.length}
              <!-- What isn't in the set, so nothing goes missing without the DJ knowing -->
              <section bind:this={leftOutEl} id="left-out" class="mx-4 lg:mx-6 mt-5 rounded-xl border border-ink-300 bg-ink-50 scroll-mt-4" aria-labelledby="left-out-title">
                <div class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                  <div class="min-w-0 flex-1">
                    <h3 id="left-out-title" class="text-[14px] font-semibold text-white">{$t('leftout.title', { count: leftOut.length })}</h3>
                    <p class="mt-0.5 text-[12px] text-ink-700 leading-snug">{$t('leftout.why')}</p>
                  </div>
                  <button type="button" class="hw-button h-9 px-3" aria-expanded={leftOutOpen} aria-controls="left-out-list" on:click={() => (leftOutOpen = !leftOutOpen)}>
                    {leftOutOpen ? $t('leftout.hide') : $t('leftout.show')}
                  </button>
                  <button type="button" class="hw-button h-9 px-3 border-brand-accent/50 hover:border-brand-accent" on:click={() => addAtEnd(leftOut.map(t => t.trackId))}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                    {$t('leftout.addAll')}
                  </button>
                </div>
                {#if leftOutOpen}
                  <ul id="left-out-list" class="border-t border-ink-200">
                    {#each leftOut.slice(0, LEFT_OUT_SHOWN) as track (track.trackId)}
                      <li class="grid grid-cols-[64px_72px_minmax(0,3fr)_minmax(0,2fr)_auto] gap-3 px-4 h-10 items-center border-b border-ink-150 last:border-b-0 text-[13px]">
                        <span class="font-display font-bold text-[12px]" style="color: {getCamelotColor(track.camelotKey)}">{track.camelotKey ?? '--'}</span>
                        <span class="font-mono text-ink-800 tabular-nums" dir="ltr">{track.bpm > 0 ? track.bpm.toFixed(1) : '--'}</span>
                        <span class="text-ink-900 truncate" title={track.name}>{track.name}</span>
                        <span class="text-ink-700 truncate" title={track.artist}>
                          {#if !track.camelotKey || !(track.bpm > 0)}<span class="me-2 text-[11px] text-amber-300/90">{$t('leftout.noKey')}</span>{/if}{track.artist}
                        </span>
                        <button type="button" class="w-7 h-7 rounded-md text-ink-600 hover:text-white hover:bg-brand-accent/20 flex items-center justify-center" title={$t('leftout.addOne')} aria-label={$t('leftout.addOne')} on:click={() => addAtEnd([track.trackId])}>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                        </button>
                      </li>
                    {/each}
                  </ul>
                  {#if leftOut.length > LEFT_OUT_SHOWN}
                    <p class="px-4 py-2 border-t border-ink-200 text-[12px] text-ink-600">{$t('leftout.more', { count: leftOut.length - LEFT_OUT_SHOWN })}</p>
                  {/if}
                {/if}
              </section>
            {/if}
            <div class="h-6"></div>
          </div>
          {@render nextPanel()}
        </div>

        <!-- SAVE BAR -->
        <div class="flex-shrink-0 h-16 bg-ink-50 border-t border-ink-200 px-4 lg:px-6 flex items-center justify-between gap-3 relative z-20">
          <button type="button" class="hw-button h-10 px-3.5" on:click={() => showImport = true}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-ink-700" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/></svg>
            <span class="whitespace-normal">{$t('export.howToImport')}</span>
          </button>
          <div class="flex items-center gap-2 min-w-0">
            {#if saveInPlace && saveTarget}
              <div class="hidden md:flex items-center gap-1.5 me-1 min-w-0 text-[12px] text-ink-600" title={$t('export.targetHint')}>
                <span class="truncate max-w-[200px]">{$t('export.target', { file: saveTarget })}</span>
                <button type="button" class="flex-shrink-0 text-ink-700 hover:text-white underline underline-offset-2 decoration-ink-500" disabled={isSaving} on:click={() => handleExport(proposedSequences.length > 1, true)}>{$t('export.change')}</button>
              </div>
            {/if}
            {#if proposedSequences.length > 1}
              <button type="button" class="hw-button h-11 px-4" title={$t('help.export')} disabled={isSaving} on:click={() => handleExport(false)}>{$t('export.active')}</button>
              <button type="button" bind:this={saveButton} class="btn-primary h-11 px-5" title={$t('export.shortcut')} disabled={isSaving} on:click={() => handleExport(true)}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                {$t('export.all', { count: proposedSequences.length })}
              </button>
            {:else}
              <button type="button" bind:this={saveButton} class="btn-primary h-11 px-6" title="{$t('help.export')} {$t('export.shortcut')}" disabled={isSaving} on:click={() => handleExport(false)}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                {$t('export.save')}
              </button>
            {/if}
          </div>
        </div>
      {/if}

    </main>
  {/if}
</div>

{#if showCappedWarning}
  <div class="fixed bottom-20 end-6 z-[99999] card border-amber-500/40 px-4 py-3 flex items-start gap-3 max-w-[340px] shadow-[0_16px_40px_rgba(0,0,0,0.5)]" role="status">
    <span class="text-amber-300" aria-hidden="true">⚠</span>
    <p class="text-[13px] text-ink-850 leading-relaxed">{$t('toast.capped')}</p>
  </div>
{/if}

{#if notice}
  <!-- Errors show here instead of a browser alert, with a way to report them -->
  <div class="fixed bottom-20 inset-x-0 mx-auto z-[99999] card border-red-500/40 ps-4 pe-2 py-3 flex items-start gap-3 w-[min(480px,calc(100vw-32px))] shadow-[0_16px_40px_rgba(0,0,0,0.5)]" role="alert">
    <span class="text-red-300 mt-0.5" aria-hidden="true">!</span>
    <div class="min-w-0 flex-1">
      <p class="text-[14px] text-ink-900 leading-relaxed">{notice}</p>
      <a href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer" class="mt-1 inline-block text-[12px] text-ink-700 hover:text-white underline underline-offset-2 decoration-ink-500" title={$t('common.reportHint')}>{$t('common.report')} ↗</a>
    </div>
    <button type="button" class="flex-shrink-0 w-8 h-8 rounded-md text-ink-600 hover:text-white hover:bg-ink-200 flex items-center justify-center" aria-label={$t('common.close')} on:click={() => notice = null}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
    </button>
  </div>
{/if}

{#if showOnboarding}
  {#snippet onboardingBody()}
    {@render numberedSteps([{ body: 'onboarding.step1' }, { body: 'onboarding.step2' }, { body: 'onboarding.step3' }])}
    <p class="rich mt-5 text-[13px] leading-relaxed text-ink-700">{@html $t('onboarding.tipKeys')}</p>
    <button type="button" class="btn-primary w-full h-11 mt-6" on:click={() => showOnboarding = false}>{$t('common.gotIt')}</button>
  {/snippet}
  {@render modalShell($t('onboarding.title'), () => showOnboarding = false, onboardingBody)}
{/if}

{#if showImport}
  {#snippet importBody()}
    <p class="mt-1 text-[13px] text-ink-700">{$t('import.subtitle')}</p>
    {@render numberedSteps([
      { title: 'import.step1Title', body: 'import.step1Body' },
      { title: 'import.step2Title', body: 'import.step2Body' },
      { title: 'import.step3Title', body: 'import.step3Body' }
    ])}
    <p class="mt-4 text-[13px] text-ink-800 leading-relaxed rich">{@html $t('import.again')}</p>
    <p class="mt-2 text-[12px] text-ink-600">{$t('import.note')}</p>
    <button type="button" class="btn-primary w-full h-11 mt-6" on:click={() => showImport = false}>{$t('common.gotIt')}</button>
    <p class="mt-2.5 text-center text-[12px] text-ink-600">
      {$t('done.problem')}
      <a href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer" class="ms-1 text-ink-700 hover:text-white underline underline-offset-2 decoration-ink-500" title={$t('common.reportHint')}>{$t('common.report')} ↗</a>
    </p>
  {/snippet}
  {@render modalShell($t('import.title'), () => showImport = false, importBody)}
{/if}

{#if showSuccessModal}
  <DoneModal fileName={lastFileName} method={lastSaveMethod} {supporters} onClose={() => showSuccessModal = false} />
{/if}

{#if showSupportModal}
  {#snippet supportBody()}
    <p class="mt-2 text-[14px] text-ink-800 leading-relaxed">{$t('wall.subtitle')}</p>
    <ul class="mt-5 grid grid-cols-3 gap-2">
      {#each [
        { key: 'wall.perk1', icon: 'M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82zM7 7h.01' },
        { key: 'wall.perk2', icon: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z' },
        { key: 'wall.perk3', icon: 'M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 16.8l-6.2 4.5 2.4-7.4L2 9.4h7.6z' }
      ] as perk}
        <li class="flex flex-col items-center gap-1.5 rounded-xl border border-ink-300 bg-ink-150 px-2 py-3 text-center">
          <span class="w-8 h-8 rounded-full bg-brand-accent/15 text-brand-accent-hover flex items-center justify-center" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><path d={perk.icon}/></svg>
          </span>
          <span class="text-[12px] font-semibold leading-tight text-ink-900">{$t(perk.key)}</span>
        </li>
      {/each}
    </ul>
    <div class="mt-5">
      <h3 class="eyebrow mb-2 flex items-center gap-2">{$t('success.supporterTitle')}{#if supporters.length > 0}<span class="normal-case tracking-normal font-normal text-ink-600">· {$t('wall.count', { count: supporters.length })}</span>{/if}</h3>
      <div class="max-h-[220px] overflow-y-auto hw-scrollbar"><SupporterWall {supporters} /></div>
    </div>
    <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer" class="btn-primary w-full h-11 mt-6">☕ {$t('success.cta')}</a>
    <p class="mt-3 text-[12px] text-ink-600 text-center">{$t('wall.join')}</p>
  {/snippet}
  {@render modalShell($t('success.cta'), () => showSupportModal = false, supportBody)}
{/if}
