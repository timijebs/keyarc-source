export const classicalToCamelot: Record<string, string> = {
  // Minor keys (A)
  'G#m': '1A', 'Abm': '1A', 'G# minor': '1A', 'Ab minor': '1A',
  'D#m': '2A', 'Ebm': '2A', 'D# minor': '2A', 'Eb minor': '2A',
  'A#m': '3A', 'Bbm': '3A', 'A# minor': '3A', 'Bb minor': '3A',
  'Fm':  '4A',              'F minor':  '4A',
  'Cm':  '5A',              'C minor':  '5A',
  'Gm':  '6A',              'G minor':  '6A',
  'Dm':  '7A',              'D minor':  '7A',
  'Am':  '8A',              'A minor':  '8A',
  'Em':  '9A',              'E minor':  '9A',
  'Bm':  '10A',             'B minor':  '10A',
  'F#m': '11A', 'Gbm': '11A', 'F# minor': '11A', 'Gb minor': '11A',
  'C#m': '12A', 'Dbm': '12A', 'C# minor': '12A', 'Db minor': '12A',

  // Major keys (B)
  'B':   '1B',  'B major':  '1B',
  'F#':  '2B',  'Gb':  '2B',  'F# major': '2B',  'Gb major': '2B',
  'C#':  '3B',  'Db':  '3B',  'C# major': '3B',  'Db major': '3B',
  'G#':  '4B',  'Ab':  '4B',  'G# major': '4B',  'Ab major': '4B',
  'D#':  '5B',  'Eb':  '5B',  'D# major': '5B',  'Eb major': '5B',
  'A#':  '6B',  'Bb':  '6B',  'A# major': '6B',  'Bb major': '6B',
  'F':   '7B',  'F major':  '7B',
  'C':   '8B',  'C major':  '8B',
  'G':   '9B',  'G major':  '9B',
  'D':   '10B', 'D major':  '10B',
  'A':   '11B', 'A major':  '11B',
  'E':   '12B', 'E major':  '12B',
};

const camelotRegex = /^([1-9]|1[0-2])[AB]$/i;

export function normalizeKey(tonalityRaw: string | undefined | null): string | null {
  if (!tonalityRaw) return null;
  
  const trimmed = tonalityRaw.trim();
  
  // 1. Check if already Camelot
  if (camelotRegex.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  
  // 2. Check dictionary
  // Try exact match, then Title Case, then lowercase
  const mapped = classicalToCamelot[trimmed] 
    || classicalToCamelot[trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase()]
    || classicalToCamelot[trimmed.toLowerCase()];
    
  if (mapped) return mapped;
  
  // Check for common variants like "A Min" -> "Am" if needed, 
  // but the dictionary covers typical Rekordbox outputs.
  
  return null;
}
