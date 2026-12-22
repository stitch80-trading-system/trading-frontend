'use client';

import type { CandlesResponse, SeriesSummary } from '@/lib/types';
import type { Source } from '@/lib/sources';
import { ProvenanceBadge } from './ProvenanceBadge';
import { formatUtc, intervalsForSymbol, symbolOptionLabel, uniqueSymbols, type Selection } from './utils';

interface ControlsBarProps {
  source: Source;
  onSourceChange: (source: Source) => void;
  seriesList: SeriesSummary[];
  selection: Selection;
  onSymbolChange: (symbol: string) => void;
  onIntervalChange: (interval: string) => void;
  currentSeries: SeriesSummary | null;
  /**
   * The *currently fetched* candles response, which Bars, Range, ADX and
   * Provenance all describe — so they agree with what's actually on screen
   * (ADX reads the same data.hasAdx the chart's ADX pane renders from). Null
   * while no candles response is loaded yet.
   */
  candles: CandlesResponse | null;
}

const SOURCE_OPTIONS: { value: Source; label: string }[] = [
  { value: 'backtest', label: 'Backtest' },
  { value: 'live', label: 'Live' },
];

export function ControlsBar({
  source,
  onSourceChange,
  seriesList,
  selection,
  onSymbolChange,
  onIntervalChange,
  currentSeries,
  candles,
}: ControlsBarProps) {
  const symbols = uniqueSymbols(seriesList);
  const intervals = intervalsForSymbol(seriesList, selection.symbol);
  const hasAdx = candles ? candles.hasAdx : null;
  const dataSource = candles ? candles.dataSource : null;
  const firstCandle = candles?.candles[0];
  const lastCandle = candles?.candles[candles.candles.length - 1];

  return (
    <div className="flex flex-wrap items-end gap-6 border-b border-slate-800 bg-slate-900/40 px-6 py-3">
      <div className="flex flex-col gap-1">
        <span className="text-xs uppercase tracking-wide text-slate-500">Source</span>
        <div className="flex overflow-hidden rounded border border-slate-700">
          {SOURCE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onSourceChange(opt.value)}
              aria-pressed={source === opt.value}
              className={`px-3 py-1.5 text-sm font-medium transition-colors ${
                source === opt.value
                  ? 'bg-sky-600 text-white'
                  : 'bg-transparent text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <label className="flex min-w-0 max-w-full flex-col gap-1">
        <span className="text-xs uppercase tracking-wide text-slate-500">Symbol</span>
        <select
          className="max-w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm text-slate-100 disabled:opacity-50"
          value={selection.symbol}
          disabled={symbols.length === 0}
          onChange={(event) => onSymbolChange(event.target.value)}
        >
          {symbols.length === 0 && <option value="">—</option>}
          {symbols.map((symbol) => (
            <option key={symbol} value={symbol}>
              {symbolOptionLabel(seriesList, symbol)}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-xs uppercase tracking-wide text-slate-500">Interval</span>
        <select
          className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm text-slate-100 disabled:opacity-50"
          value={selection.interval}
          disabled={intervals.length === 0}
          onChange={(event) => onIntervalChange(event.target.value)}
        >
          {intervals.length === 0 && <option value="">—</option>}
          {intervals.map((interval) => (
            <option key={interval} value={interval}>
              {interval}
            </option>
          ))}
        </select>
      </label>

      <div className="flex flex-col gap-1">
        <span className="text-xs uppercase tracking-wide text-slate-500">Venue</span>
        <span className="text-sm text-slate-200">{currentSeries?.venue ?? '—'}</span>
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-xs uppercase tracking-wide text-slate-500">Cluster</span>
        <span className="text-sm text-slate-200">{currentSeries?.clusterId ?? '—'}</span>
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-xs uppercase tracking-wide text-slate-500">Tier</span>
        <span className="text-sm text-slate-200">{currentSeries?.tier ?? '—'}</span>
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-xs uppercase tracking-wide text-slate-500">Bars</span>
        <span className="text-sm text-slate-200">{candles ? candles.totalBars.toLocaleString() : '—'}</span>
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-xs uppercase tracking-wide text-slate-500">Range</span>
        <span className="text-sm text-slate-200">
          {firstCandle && lastCandle ? `${formatUtc(firstCandle.time)} → ${formatUtc(lastCandle.time)}` : '—'}
        </span>
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-xs uppercase tracking-wide text-slate-500">ADX</span>
        <span className="text-sm text-slate-200">{hasAdx === null ? '—' : hasAdx ? 'computed' : 'not computed'}</span>
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-xs uppercase tracking-wide text-slate-500">Provenance</span>
        {dataSource === null ? (
          <span className="text-sm text-slate-200">—</span>
        ) : (
          <ProvenanceBadge dataSource={dataSource} />
        )}
      </div>
    </div>
  );
}
