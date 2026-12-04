// Small helpers for optional track metadata read from Rekordbox <TRACK> attributes.

/**
 * Pull a 1-10 energy level out of the Comments field, e.g. "8A - Energy 7"
 * (Mixed In Key's default comment format) or a bare "E7". Returns null if none.
 */
export function parseEnergyTag(comments: string): number | null {
  if (!comments) return null;
  const m = comments.match(/\benergy\s*[:=-]?\s*(10|[1-9])\b/i) ?? comments.match(/\bE(10|[1-9])\b/);
  return m ? parseInt(m[1], 10) : null;
}
