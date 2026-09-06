import type { DataSource } from '@/lib/types';

/**
 * Visual state for ProvenanceBadge.tsx. `className` carries the full
 * border/background/text classes for the badge's color: the quality panel's
 * emerald (good) / amber (warning) palette, plus a red "loudest" tier for
 * `mixed`, shared with ChartsExplorer's error banner.
 */
export interface ProvenanceBadgeState {
  tone: DataSource;
  label: string;
  className: string;
}

const VENUE_CLASSES = 'border-emerald-900 bg-emerald-950/30 text-emerald-300';
const WARNING_CLASSES = 'border-amber-800 bg-amber-950/30 text-amber-200';
const SEVERE_CLASSES = 'border-red-800 bg-red-950/40 text-red-300';

/**
 * Pure mapping from a data_source value to a badge state.
 *
 * Renders for `'venue'` too, not only for non-venue values — the whole
 * point of this badge is that its absence must never be ambiguous (see the
 * spec's governing design rule: if venue showed no badge, a bug that
 * dropped the badge would make any series look like venue). And it is
 * deliberately defensive about its input: only the exact strings `'venue'`,
 * `'proxy'`, and `'mixed'` are recognised. Everything else — `'unknown'`,
 * `null`, `undefined`, an empty string, a typo, a future value this UI
 * doesn't know about yet — renders as the `'unknown'` warning state. That
 * is the security-relevant property here: a bug that fails to compute or
 * forward `data_source` (leaving it null/missing/odd) must NEVER cause a
 * series to render with the calm venue badge. This mirrors the engine,
 * where absent provenance maps to `"unknown"` rather than defaulting to
 * `"venue"`.
 */
export function getProvenanceBadgeState(value: string | null | undefined): ProvenanceBadgeState {
  if (value === 'venue') {
    return { tone: 'venue', label: 'VENUE', className: VENUE_CLASSES };
  }

  if (value === 'proxy') {
    return {
      tone: 'proxy',
      label: 'PROXY · Yahoo daily · may not gate capital',
      className: WARNING_CLASSES,
    };
  }

  if (value === 'mixed') {
    return {
      tone: 'mixed',
      label: 'MIXED SOURCES · may not gate capital',
      className: SEVERE_CLASSES,
    };
  }

  // 'unknown', null, undefined, or any unrecognised string all land here.
  return {
    tone: 'unknown',
    label: 'UNKNOWN · may not gate capital',
    className: WARNING_CLASSES,
  };
}
