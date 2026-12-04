// 12.4 Sequencing presets per playlist.
// Stored in localStorage only. Never synced, never sent anywhere.

export type SequencingMode = 'safe' | 'club';
export type SequencingStrategy = 'forced' | 'pure';

export type SequencingPreset = {
  mode: SequencingMode;
  tolerance: number;
  strategy: SequencingStrategy;
};

export const DEFAULT_PRESET: SequencingPreset = {
  mode: 'safe',
  tolerance: 4.0,
  strategy: 'pure',
};

const PREFIX = 'keyarc_preset_v2:';

/**
 * Build a storage key from the playlist *paths* (e.g. "Techno / Peak Time"),
 * not from the per-parse playlist ids, which are regenerated on every file load.
 * Multi-playlist selections get their own key (order-independent).
 */
export function presetKey(playlistPaths: string[]): string {
  return PREFIX + JSON.stringify([...playlistPaths].sort());
}

export function sanitizePreset(raw: unknown): SequencingPreset {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const tol = Number(r.tolerance);
  return {
    mode: r.mode === 'safe' || r.mode === 'club' ? r.mode : DEFAULT_PRESET.mode,
    strategy: r.strategy === 'forced' || r.strategy === 'pure' ? r.strategy : DEFAULT_PRESET.strategy,
    tolerance:
      r.tolerance !== null && r.tolerance !== '' && Number.isFinite(tol)
        ? Math.min(10, Math.max(0, tol))
        : DEFAULT_PRESET.tolerance,
  };
}

/** Returns the stored preset, or null if this playlist has none (or storage is unavailable). */
export function readPreset(key: string): SequencingPreset | null {
  try {
    const stored = localStorage.getItem(key);
    return stored ? sanitizePreset(JSON.parse(stored)) : null;
  } catch {
    return null;
  }
}

export function writePreset(key: string, preset: SequencingPreset): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(preset));
    return true;
  } catch {
    return false;
  }
}

export function clearPreset(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* storage unavailable: nothing to clear */
  }
}

export function isDefaultPreset(p: SequencingPreset): boolean {
  return (
    p.mode === DEFAULT_PRESET.mode &&
    p.strategy === DEFAULT_PRESET.strategy &&
    p.tolerance === DEFAULT_PRESET.tolerance
  );
}
