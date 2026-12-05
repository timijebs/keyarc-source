import type { Track } from './types';
import { parseRekordboxXml } from './parseXml';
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
