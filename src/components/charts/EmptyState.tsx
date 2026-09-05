interface EmptyStateProps {
  tableName: string;
}

/**
 * Rendered instead of the chart whenever the current selection has zero
 * candles — most commonly source=live, whose table legitimately has 0 rows
 * because no realtime producer is running yet. Not an error state.
 */
export function EmptyState({ tableName }: EmptyStateProps) {
  return (
    <div className="flex flex-1 items-center justify-center rounded border border-dashed border-slate-700 bg-slate-900/30 px-6 py-24 text-center">
      <p className="max-w-md text-sm text-slate-400">
        No bars in <code className="rounded bg-slate-800 px-1 py-0.5 text-slate-300">{tableName}</code> for this
        selection — no realtime producer is running.
      </p>
    </div>
  );
}
