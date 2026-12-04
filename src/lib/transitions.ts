// 12.1 Transition insights: pure, client-side scoring of adjacent track pairs.
import type { Track } from './types';
import { getHarmonicRelationship, type HarmonicRelationship } from './sequencer';

export type TransitionInsight = {
  /** null when either track has no recognised key. */
  relationship: HarmonicRelationship | null;
  /** +1 / -1 for ADJACENT moves around the wheel, otherwise 0. */
  step: number;
  /** null when either BPM is unknown (0). */
  bpmDelta: number | null;
  bpmDeltaPct: number | null;
  /** Short badge text for the MOVE column. */
  badge: string;
  /** Full human-readable explanation, used for hover text. */
  description: string;
};

const REL_LABEL: Record<HarmonicRelationship, string> = {
  SAME: 'Same key',
  RELATIVE: 'Relative major/minor',
  ADJACENT: 'Adjacent Camelot step',
  PLUS_2: '+2 energy boost',
  PLUS_7: '+7 high-energy jump',
  INCOMPATIBLE: 'Key clash',
};

function adjacentStep(from: string, to: string): number {
  const a = parseInt(from, 10);
  const b = parseInt(to, 10);
  return (a % 12) + 1 === b ? 1 : -1;
}

export function getTransitionInsight(prev: Track, curr: Track): TransitionInsight {
  const relationship = getHarmonicRelationship(prev.camelotKey, curr.camelotKey);
  const step =
    relationship === 'ADJACENT' ? adjacentStep(prev.camelotKey!, curr.camelotKey!) : 0;

  const hasBpm = prev.bpm > 0 && curr.bpm > 0;
  const bpmDelta = hasBpm ? curr.bpm - prev.bpm : null;
  const bpmDeltaPct = hasBpm ? ((curr.bpm - prev.bpm) / prev.bpm) * 100 : null;

  let badge: string;
  switch (relationship) {
    case null: badge = '--'; break;
    case 'SAME': badge = '='; break;
    case 'RELATIVE': badge = 'A/B'; break;
    case 'ADJACENT': badge = step > 0 ? '+1' : '-1'; break;
    case 'PLUS_2': badge = '+2'; break;
    case 'PLUS_7': badge = '+7'; break;
    default: badge = 'WARN';
  }

  const keyPart = relationship
    ? `${prev.camelotKey} → ${curr.camelotKey}: ${REL_LABEL[relationship]}${relationship === 'ADJACENT' ? ` (${badge})` : ''}`
    : 'Key unknown for one of these tracks';
  const bpmPart =
    bpmDelta === null || bpmDeltaPct === null
      ? 'BPM unknown'
      : `${bpmDelta >= 0 ? '+' : ''}${bpmDelta.toFixed(2)} BPM (${bpmDeltaPct >= 0 ? '+' : ''}${bpmDeltaPct.toFixed(1)}%)`;

  return { relationship, step, bpmDelta, bpmDeltaPct, badge, description: `${keyPart} · ${bpmPart}` };
}
