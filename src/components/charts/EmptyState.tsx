import type { Source } from '@/lib/sources';

interface EmptyStateProps {
  source: Source;
  tableName: string;
  /** The selected (symbol, interval), when there is one — omitted when the
   *  whole source has no series at all (nothing to name). */
  symbol?: string;
  interval?: string;
}

/**
 * Rendered instead of the chart whenever the current selection has zero
 * candles. The wording is source-aware, because "zero rows" means something
 * different for each source:
 *  - `live`: legitimately empty whenever no realtime producer is running —
 *    not an error state.
 *  - `backtest`: Phase 5 backfills 94 instruments and never expects a
 *    selected series to come back empty, so this reads as a problem to
 *    investigate, not something explained away.
 */
export function EmptyState({ source, tableName, symbol, interval }: EmptyStateProps) {
  const tableCode = <code className="rounded bg-slate-800 px-1 py-0.5 text-slate-300">{tableName}</code>;
  const selectionSuffix = symbol && interval ? ` for ${symbol} ${interval}` : '';

  return (
    <div className="flex flex-1 items-center justify-center rounded border border-dashed border-slate-700 bg-slate-900/30 px-6 py-24 text-center">
      <p className="max-w-md text-sm text-slate-400">
        {source === 'live' ? (
          <>No bars in {tableCode} for this selection — no realtime producer is running.</>
        ) : (
          <>
            No bars in {tableCode}
            {selectionSuffix} — this series is empty and may indicate a failed backfill.
          </>
        )}
      </p>
    </div>
  );
}
