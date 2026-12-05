import { XMLParser } from 'fast-xml-parser';
import { normalizeKey } from './keyNormalization';
import { parseEnergyTag } from './trackMeta';
import type { Track, ParseResult, Playlist } from './types';
import { sequenceTracks, sortAlternatives, type SequencingOptions } from './sequencer';
import { buildSet, type SetPlan, type BuildOptions } from './setBuilder';

// Web worker message handling
self.onmessage = async (e: MessageEvent) => {
  const { type, payload } = e.data;

  if (type === 'PARSE_XML') {
    try {
      const xmlString = payload;
      const result = parseRekordboxXml(xmlString);
      self.postMessage({ type: 'PARSE_SUCCESS', payload: result });
    } catch (err: any) {
      self.postMessage({ type: 'PARSE_ERROR', payload: err.message });
    }
  } else if (type === 'SEQUENCE') {
    try {
      const { tracks, options } = payload as { tracks: Track[], options: SequencingOptions };
      const result = sequenceTracks(tracks, options);
      self.postMessage({ type: 'SEQUENCE_SUCCESS', payload: result });
    } catch (err: any) {
      self.postMessage({ type: 'SEQUENCE_ERROR', payload: err.message });
    }
  } else if (type === 'ALTERNATIVES') {
    // Best-effort extra: what Energy boost / Every track would keep. Failures stay silent.
    try {
      const { tracks, options, reqId } = payload as { tracks: Track[]; options: SequencingOptions; reqId: number };
      self.postMessage({ type: 'ALTERNATIVES_SUCCESS', payload: { reqId, ...sortAlternatives(tracks, options) } });
    } catch { /* ignore */ }
  } else if (type === 'BUILD_SET') {
    try {
      const { tracks, plan, options } = payload as { tracks: Track[]; plan: SetPlan; options: BuildOptions };
      self.postMessage({ type: 'BUILD_SET_SUCCESS', payload: buildSet(tracks, plan, options) });
    } catch (err: any) {
      self.postMessage({ type: 'BUILD_SET_ERROR', payload: err.message });
    }
  }
};

function parseRekordboxXml(xmlString: string): ParseResult {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    // Prevent parsing massive values as numbers when they should be strings, except what we explicitly need.
    parseAttributeValue: false 
  });

  const parsedObj = parser.parse(xmlString);

  if (!parsedObj || !parsedObj.DJ_PLAYLISTS || !parsedObj.DJ_PLAYLISTS.COLLECTION) {
    throw new Error('Invalid or missing Rekordbox collection structure (<DJ_PLAYLISTS> -> <COLLECTION> not found)');
  }

  // Handle single track vs array of tracks (fast-xml-parser converts single elements to objects instead of arrays)
  let rawTracks = parsedObj.DJ_PLAYLISTS.COLLECTION.TRACK || [];
  if (!Array.isArray(rawTracks)) {
    rawTracks = [rawTracks];
  }

  const tracks: Track[] = [];
  let unmatchedKeys = 0;

  for (const t of rawTracks) {
    const trackIdRaw = t['@_TrackID'];
    if (!trackIdRaw) continue;

    const trackId = parseInt(trackIdRaw, 10);
    const name = t['@_Name'] || '';
    const artist = t['@_Artist'] || '';
    const bpmRaw = t['@_AverageBpm'];
    const bpm = bpmRaw ? parseFloat(bpmRaw) : 0;
    const tonalityRaw = t['@_Tonality'] || '';

    const camelotKey = normalizeKey(tonalityRaw);
    if (!camelotKey) {
      unmatchedKeys++;
    }

    const totalTime = parseInt(t['@_TotalTime'], 10);
    const ratingRaw = parseInt(t['@_Rating'], 10);

    tracks.push({
      trackId,
      name,
      artist,
      bpm,
      tonalityRaw,
      camelotKey,
      genre: String(t['@_Genre'] ?? '').trim(),
      durationSec: totalTime > 0 ? totalTime : 0,
      // Rekordbox stores stars as 0/51/102/153/204/255
      rating: ratingRaw > 0 ? Math.round(ratingRaw / 51) : 0,
      energyTag: parseEnergyTag(String(t['@_Comments'] ?? ''))
    });
  }

  // Extract playlists
  const playlists: Playlist[] = [];
  
  function extractPlaylists(node: any, currentPath: string = '') {
    if (!node) return;
    
    // Type="0" is a folder, Type="1" is a playlist
    const type = node['@_Type'];
    let nodeName = node['@_Name'] || 'Unnamed';
    
    // ROOT node doesn't need to be in the path
    if (nodeName === 'ROOT' && type === '0' && currentPath === '') {
      nodeName = '';
    }
    
    const newPath = currentPath ? (nodeName ? `${currentPath} / ${nodeName}` : currentPath) : nodeName;
    
    if (type === '1') {
      let rawPlaylistTracks = node.TRACK || [];
      if (!Array.isArray(rawPlaylistTracks)) {
        rawPlaylistTracks = [rawPlaylistTracks];
      }
      
      const trackIds = rawPlaylistTracks
        .map((t: any) => parseInt(t['@_Key'], 10))
        .filter((id: number) => !isNaN(id));
        
      playlists.push({
        id: crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substr(2, 9),
        name: newPath || nodeName,
        trackIds
      });
    }
    
    // Recurse into children
    let children = node.NODE;
    if (children) {
      if (!Array.isArray(children)) children = [children];
      for (const child of children) {
        extractPlaylists(child, newPath);
      }
    }
  }

  if (parsedObj.DJ_PLAYLISTS.PLAYLISTS && parsedObj.DJ_PLAYLISTS.PLAYLISTS.NODE) {
    let rootNodes = parsedObj.DJ_PLAYLISTS.PLAYLISTS.NODE;
    if (!Array.isArray(rootNodes)) rootNodes = [rootNodes];
    for (const root of rootNodes) {
      extractPlaylists(root);
    }
  }

  return {
    tracks,
    playlists,
    totalParsed: tracks.length,
    unmatchedKeys,
    parsedObj
  };
}
