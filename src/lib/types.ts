export type Track = {
  trackId: number;
  name: string;
  artist: string;
  bpm: number;
  tonalityRaw: string;
  camelotKey: string | null;
  // Optional extras used by the set builder and next-track picks.
  // All come straight from the Rekordbox <TRACK> attributes; missing = unknown.
  genre?: string;           // Genre
  durationSec?: number;     // TotalTime (seconds)
  rating?: number;          // Rating, converted to 0-5 stars
  energyTag?: number | null;// 1-10 energy level found in Comments (e.g. Mixed In Key "Energy 7")
};

export type Playlist = {
  id: string;
  name: string;
  trackIds: number[];
};

export type ParseResult = {
  tracks: Track[];
  playlists: Playlist[];
  totalParsed: number;
  unmatchedKeys: number;
  parsedObj?: any; // The raw JSON object from fast-xml-parser
};
