import type { Translate } from '../i18n';

// Tooltip copy. Built from the active dictionary so it follows the selected language.
// Two-part tooltips render a bold title above a muted description for each option.
const option = (title: string, desc: string, last = false) =>
  `<span class='text-white font-bold mb-1 block'>${title}</span><span class='text-ink-700 block ${last ? '' : 'mb-3 '}leading-relaxed'>${desc}</span>`;

export function helpText(t: Translate) {
  return {
    ENERGY_CURVE: t('help.energyCurve'),
    MOVE_COLUMN: t('help.moveColumn'),
    HARMONIC_MODE: option(t('options.modeSafe'), t('help.modeSafe')) + option(t('options.modeClub'), t('help.modeClub'), true),
    STRATEGY: option(t('options.natural'), t('help.natural')) + option(t('options.forced'), t('help.forced'), true),
    BPM_TOLERANCE: t('help.bpmTolerance'),
    EXPORT: t('help.export'),
  };
}
