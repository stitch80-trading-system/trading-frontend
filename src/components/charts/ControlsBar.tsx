'use client';

import type { DataSource, SeriesSummary } from '@/lib/types';
import type { Source } from '@/lib/sources';
import { ProvenanceBadge } from './ProvenanceBadge';
import { formatUtc, intervalsForSymbol, symbolHasProxyData, uniqueSymbols, type Selection } from './utils';

interface ControlsBarProps {
  source: Source;
  onSourceChange: (source: Source) => void;
  seriesList: SeriesSummary[];
  seriesLoading: boolean;
  selection: Selection;
  onSymbolChange: (symbol: string) => void;
  onIntervalChange: (interval: string) => void;
  currentSeries: SeriesSummary | null;
  /**
   * ADX availability for the *currently fetched* candles response — the
   * same value the chart's ADX pane renders from (data.hasAdx), not the
   * whole-series `currentSeries.hasAdx`. Those two used to disagree under
   * truncation (whole series has ADX somewhere, but not in the fetched
   * window), so this field reads "computed"/"not computed" and the pane
   * would show/hide in agreement. Null while no candles response is loaded
   * yet.
   */
  hasAdx: boolean | null;
  /**
   * Data provenance for the *currently fetched* candles response — same
   * truncation rationale as hasAdx above: the whole-series
   * `currentSeries.dataSource` can disagree with the fetched window, so
   * this renders what's actually on screen. Null while no candles response
   * is loaded yet.
   */
  dataSource: DataSource | null;
}

const SOURCE_OPTIONS: { value: Source; label: string }[] = [
  { value: 'backtest', label: 'Backtest' },
  { value: 'live', label: 'Live' },
];

export function ControlsBar({
  source,
  onSourceChange,
  seriesList,
  seriesLoading,
  selection,
  onSymbolChange,
  onIntervalChange,
  currentSeries,
  hasAdx,
  dataSource,
}: ControlsBarProps) {
  const symbols = uniqueSymbols(seriesList);
  const intervals = intervalsForSymbol(seriesList, selection.symbol);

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

      <label className="flex flex-col gap-1">
        <span className="text-xs uppercase tracking-wide text-slate-500">Symbol</span>
        <select
          className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm text-slate-100 disabled:opacity-50"
          value={selection.symbol}
          disabled={symbols.length === 0}
          onChange={(event) => onSymbolChange(event.target.value)}
        >
          {symbols.length === 0 && <option value="">—</option>}
          {symbols.map((symbol) => (
            <option key={symbol} value={symbol}>
              {symbolHasProxyData(seriesList, symbol) ? `${symbol} · proxy` : symbol}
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
        <span className="text-xs uppercase tracking-wide text-slate-500">Bars</span>
        <span className="text-sm text-slate-200">
          {seriesLoading ? '…' : (currentSeries?.barCount.toLocaleString() ?? '—')}
        </span>
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-xs uppercase tracking-wide text-slate-500">Range</span>
        <span className="text-sm text-slate-200">
          {currentSeries ? `${formatUtc(currentSeries.firstTime)} → ${formatUtc(currentSeries.lastTime)}` : '—'}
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
