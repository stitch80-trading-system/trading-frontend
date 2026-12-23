'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { IChartApi } from 'lightweight-charts';
import type { CandlesResponse, SeriesResponse, SeriesSummary } from '@/lib/types';
import { SOURCES, type Source } from '@/lib/sources';
import { DatabaseUnavailable } from '@/components/DatabaseUnavailable';
import { SiteNav } from '@/components/SiteNav';
import { isDbErrorCode } from '@/lib/dbErrors';
import { ControlsBar } from './ControlsBar';
import { QualityPanel } from './QualityPanel';
import { SignalLegend } from './SignalLegend';
import { CandleChart } from './CandleChart';
import { EmptyState } from './EmptyState';
import {
  resolveIntervalForSymbol,
  resolveSelection,
  unmetRequest,
  type Selection,
} from './utils';

// The API caps `limit` at 20000 (src/app/api/candles/route.ts) and defaults
// to 6000. Every series in this database is well under that ceiling (the
// largest today is 5,869 bars), so requesting the max explicitly guarantees
// the chart always gets the whole series — under-fetching would leave a
// truncation cutoff that is indistinguishable from a real data gap.
const CANDLES_LIMIT = 20000;

// A stable empty-array reference for the "no result yet" case, so it
// doesn't read as a changed dependency on every render (a fresh `[]`
// literal would not be === the previous render's `[]`).
const EMPTY_SERIES: SeriesSummary[] = [];

// Each candles result is tagged with the request key it answers
// (source+symbol+interval) rather than living in its own "loading"
// boolean set at the top of an effect. Loading/error/ready are then derived
// during render by comparing that tag to the *current* key — e.g. switching
// source=live away from a symbol that no longer exists can't leave a stale
// chart on screen, because a result whose key doesn't match the current
// selection is simply never used, and there's nothing to remember to reset.
// The series list comes from the registry and doesn't depend on the source, so
// its result carries no key: it is fetched once.
type SeriesResult =
  | { status: 'ready'; series: SeriesSummary[] }
  | { status: 'error'; message: string };

type CandlesResult =
  | { key: string; status: 'ready'; data: CandlesResponse }
  | { key: string; status: 'error'; message: string };

function selectionKey(source: Source, selection: Selection): string | null {
  if (!selection.symbol || !selection.interval) {
    return null;
  }
  return `${source}:${selection.symbol}:${selection.interval}`;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** The API's error code where the UI has its own wording for it, the status otherwise. */
async function requestError(res: Response, path: string): Promise<Error> {
  const body = (await res.json().catch(() => null)) as { code?: string } | null;
  return new Error(isDbErrorCode(body?.code) ? body.code : `GET ${path} failed: ${res.status}`);
}

function ErrorBanner({ message }: { message: string }) {
  if (isDbErrorCode(message)) return <DatabaseUnavailable code={message} />;
  return (
    <p className="rounded border border-red-800 bg-red-950/40 px-3 py-2 text-sm text-red-300">Error: {message}</p>
  );
}

export function ChartsExplorer({
  initialSelection,
  requested,
}: {
  initialSelection: Selection;
  /** What the URL actually carried, before defaults. */
  requested: Partial<Selection>;
}) {
  // Once the user picks a series, what the URL asked for stops mattering.
  const [picked, setPicked] = useState(false);
  const [source, setSource] = useState<Source>('backtest');
  const [selection, setSelection] = useState<Selection>(initialSelection);

  const [seriesResult, setSeriesResult] = useState<SeriesResult | null>(null);
  const [candlesResult, setCandlesResult] = useState<CandlesResult | null>(null);

  const chartApiRef = useRef<IChartApi | null>(null);
  // Whether the user has taken control of the time scale (zoomed,
  // panned, or jumped to a gap) for the *current* candles payload —
  // read and written by CandleChart and QualityPanel, reset here
  // whenever a new payload replaces the current one so the fresh
  // series fits again.
  const userControlledRangeRef = useRef<boolean>(false);

  // Fetch the (symbol, interval) catalog once, then resolve the initial
  // selection against it.
  useEffect(() => {
    let cancelled = false;

    fetch('/api/series')
      .then(async (res) => {
        if (!res.ok) throw await requestError(res, '/api/series');
        return res.json() as Promise<SeriesResponse>;
      })
      .then((body) => {
        if (cancelled) return;
        setSeriesResult({ status: 'ready', series: body.series });
        setSelection((prev) => resolveSelection(body.series, prev));
      })
      .catch((err: unknown) => {
        if (!cancelled) setSeriesResult({ status: 'error', message: errorMessage(err) });
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch candles for the resolved selection. Skipped entirely when there is
  // nothing valid to select (empty series list — the registry has no enabled
  // series).
  useEffect(() => {
    if (!selection.symbol || !selection.interval) {
      return;
    }
    const key = `${source}:${selection.symbol}:${selection.interval}`;
    let cancelled = false;

    const params = new URLSearchParams({
      source,
      symbol: selection.symbol,
      interval: selection.interval,
      limit: String(CANDLES_LIMIT),
    });

    fetch(`/api/candles?${params}`)
      .then(async (res) => {
        if (!res.ok) throw await requestError(res, '/api/candles');
        return res.json() as Promise<CandlesResponse>;
      })
      .then((data) => {
        if (!cancelled) {
          userControlledRangeRef.current = false;
          setCandlesResult({ key, status: 'ready', data });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setCandlesResult({ key, status: 'error', message: errorMessage(err) });
      });

    return () => {
      cancelled = true;
    };
  }, [source, selection.symbol, selection.interval]);

  const seriesList = seriesResult?.status === 'ready' ? seriesResult.series : EMPTY_SERIES;
  const seriesError = seriesResult?.status === 'error' ? seriesResult.message : null;
  const seriesLoading = seriesResult === null;

  // Only trust a candles result when it answers the *current* request — a
  // result for a source or selection we've since moved away from is treated
  // as "not there yet" rather than rendered stale.
  const currentKey = selectionKey(source, selection);
  const candlesForSelection = candlesResult && candlesResult.key === currentKey ? candlesResult : null;
  const candles = candlesForSelection?.status === 'ready' ? candlesForSelection.data : null;
  const candlesError = candlesForSelection?.status === 'error' ? candlesForSelection.message : null;
  const candlesLoading = currentKey !== null && candlesForSelection === null;

  const currentSeries = useMemo(
    () => seriesList.find((s) => s.symbol === selection.symbol && s.interval === selection.interval) ?? null,
    [seriesList, selection.symbol, selection.interval]
  );

  function handleSymbolChange(nextSymbol: string) {
    setPicked(true);
    setSelection((prev) => ({
      symbol: nextSymbol,
      interval: resolveIntervalForSymbol(seriesList, nextSymbol, prev.interval),
    }));
  }

  function handleIntervalChange(nextInterval: string) {
    setPicked(true);
    setSelection((prev) => ({ ...prev, interval: nextInterval }));
  }

  const noSeries = !seriesLoading && !seriesError && seriesList.length === 0;
  const unmet = !picked && seriesList.length > 0 ? unmetRequest(requested, selection) : null;
  const emptyCandles = candles !== null && candles.barCount === 0;

  return (
    <div className="flex min-h-0 grow basis-0 flex-col overflow-hidden bg-[#0a0e14] text-slate-100">
      <header className="border-b border-slate-800 px-6 py-4">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-lg font-semibold tracking-tight">Trading Chart Viewer</h1>
          <SiteNav active="charts" />
        </div>
        <p className="text-sm text-slate-400">
          Backtest &amp; live candles, EMA ribbon, ADX and data-quality gap inspection.
        </p>
      </header>

      <ControlsBar
        source={source}
        onSourceChange={setSource}
        seriesList={seriesList}
        selection={selection}
        onSymbolChange={handleSymbolChange}
        onIntervalChange={handleIntervalChange}
        currentSeries={currentSeries}
        candles={candles}
      />

      <main className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-6 py-3">
        {seriesError && <ErrorBanner message={seriesError} />}
        {!seriesError && seriesLoading && <p className="text-sm text-slate-400">Loading series…</p>}

        {unmet && (
          <p role="status" className="text-sm text-amber-300">
            {unmet} is not in the registry. Showing {selection.symbol} {selection.interval}.
          </p>
        )}

        {noSeries && (
          <p className="text-sm text-slate-400">The instrument registry has no enabled series.</p>
        )}

        {!noSeries && !seriesLoading && !seriesError && (
          <>
            {candlesError && <ErrorBanner message={candlesError} />}
            {!candlesError && candlesLoading && <p className="text-sm text-slate-400">Loading candles…</p>}

            {!candlesLoading && !candlesError && candles && emptyCandles && (
              <EmptyState
                source={source}
                tableName={SOURCES[source]}
                symbol={selection.symbol}
                interval={selection.interval}
              />
            )}

            {!candlesLoading && !candlesError && candles && !emptyCandles && (
              <>
                <QualityPanel
                  quality={candles.quality}
                  interval={candles.interval}
                  barCount={candles.barCount}
                  totalBars={candles.totalBars}
                  truncated={candles.truncated}
                  chartApiRef={chartApiRef}
                  userControlledRangeRef={userControlledRangeRef}
                />
                <SignalLegend signals={candles.signals} />
                <CandleChart
                  data={candles}
                  chartApiRef={chartApiRef}
                  userControlledRangeRef={userControlledRangeRef}
                />
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
