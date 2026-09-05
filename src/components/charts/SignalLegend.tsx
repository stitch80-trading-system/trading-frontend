import type { Signal } from '@/lib/types';

interface SignalLegendProps {
  signals: Signal[];
}

/**
 * Verbatim wording from the strategy docs for the two commonest — and most
 * misleadingly-named — signal types. Everything else falls back to its raw
 * type name with no tooltip; we don't have correction text for those.
 */
const SIGNAL_TYPE_DESCRIPTIONS: Record<string, string> = {
  EMA21_CONFLUENCE:
    'Close has reached EMA(21) — close <= EMA(21) for BUY, >= for SELL — while in the ribbon zone. A half-plane, not a proximity band.',
  RIBBON_MIDPOINT: 'Close is within 0.1% of EMA(34 Close), the middle of the ribbon.',
};

/**
 * Signal-type counts for the bars currently loaded, ordered by frequency —
 * not a static list of all seven types. One type is typically ~85% of all
 * signals and several are in single digits, so equal-weight listing would
 * misrepresent the data.
 */
export function SignalLegend({ signals }: SignalLegendProps) {
  if (signals.length === 0) {
    return null;
  }

  const counts = new Map<string, number>();
  for (const signal of signals) {
    const type = signal.signalType ?? 'UNKNOWN';
    counts.set(type, (counts.get(type) ?? 0) + 1);
  }
  const ordered = [...counts.entries()].sort((a, b) => b[1] - a[1]);

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 text-xs">
      <span className="uppercase tracking-wide text-slate-500">Signals ({signals.length})</span>
      {ordered.map(([type, count]) => (
        <span
          key={type}
          title={SIGNAL_TYPE_DESCRIPTIONS[type]}
          className="cursor-help rounded-full border border-slate-700 bg-slate-900/60 px-2 py-1 text-slate-300"
        >
          {type} <span className="text-slate-500">×{count}</span>
        </span>
      ))}
    </div>
  );
}
