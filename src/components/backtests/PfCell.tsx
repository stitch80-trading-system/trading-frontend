import {
  classifyPf,
  GATE_PROFIT_FACTOR,
  highlightsGate,
  type ConcentrationStatus,
  type WindowStats,
} from '@/lib/backtests/stats';

/** The two numbers every judgement about a profit factor needs. */
export type PfInput = Pick<WindowStats, 'trades' | 'profitFactor'> | null;

/** Set when the figure pools several series, so the highlight can depend on concentration. */
export type PooledInput = { seriesCount: number; status: ConcentrationStatus };

interface PfProps {
  stats: PfInput;
  column: 'train' | 'test';
  pooled?: PooledInput;
}

/**
 * A profit factor with its trade count. `column` matters: train is dimmed, and
 * only a usable test figure is ever highlighted.
 */
export function PfValue({ stats, column, pooled }: PfProps) {
  const full: WindowStats | null = stats && {
    grossProfit: 0,
    grossLoss: 0,
    returnPct: null,
    maxDdPct: null,
    winRate: null,
    ...stats,
  };
  const kind = classifyPf(full);
  const trades = <span className="ml-2 text-xs text-slate-500">n={full?.trades ?? 0}</span>;

  if (full === null || kind === 'no-trades') {
    return (
      <span className="text-slate-500">
        no trades{trades}
      </span>
    );
  }

  const value = full.profitFactor === null ? 'no losses' : full.profitFactor.toFixed(2);
  const gate = column === 'test' && highlightsGate(full, pooled);
  const tone = kind === 'noise' ? 'text-slate-500' : gate ? 'font-semibold text-emerald-300' : column === 'train' ? 'text-slate-400' : 'text-slate-100';

  return (
    <span className={tone}>
      {value}
      {gate && <span className="ml-1 text-xs">≥{GATE_PROFIT_FACTOR}</span>}
      {kind === 'noise' && (
        <span className="ml-1 rounded border border-slate-700 px-1 text-[10px] uppercase text-slate-500">noise</span>
      )}
      {trades}
    </span>
  );
}

export function PfCell(props: PfProps) {
  return (
    <td className="whitespace-nowrap border-b border-slate-800/70 px-3 py-1.5 text-right align-top">
      <PfValue {...props} />
    </td>
  );
}
