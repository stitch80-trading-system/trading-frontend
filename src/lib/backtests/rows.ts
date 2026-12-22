import { filterKey, isShipped, type Scope, type StrategyConfig } from './config';
import {
  concentrationStatus,
  MIN_TRADES,
  parseMetrics,
  pool,
  type ConcentrationStatus,
  type PooledStats,
  type WindowStats,
} from './stats';

export interface InstrumentRow {
  symbol: string;
  interval: string;
  venue: string;
  clusterId: string;
  underlying: string;
  tier: string;
  capitalEligible: boolean;
  costsModelled: boolean;
  train: WindowStats | null;
  test: WindowStats | null;
}

/** One backtest_result cell joined to its registry series. */
export type RawInstrumentCell = Omit<InstrumentRow, 'train' | 'test'> & { evalWindow: string; metrics: unknown };

export interface SelectionRow {
  level: string;
  scopeKey: string;
  config: StrategyConfig;
  train: { trades: number; profitFactor: number | null; series: number | null };
  test: { trades: number; profitFactor: number | null; series: number | null };
  gap: number | null;
  candidates: number;
  testPfAtLeastGate: boolean;
  trainPool: PooledStats | null;
  testPool: PooledStats | null;
  scopeSeriesCount: number;
  /** Distinct underlyings behind the test pool; null when there is no pool. */
  testUnderlyings: number | null;
}

export type StoredSelection = Omit<SelectionRow, 'trainPool' | 'testPool' | 'scopeSeriesCount' | 'testUnderlyings'>;

export interface SelectionCell {
  level: string;
  scopeKey: string;
  symbol: string;
  interval: string;
  family: string;
  clusterId: string;
  underlying: string;
  capitalEligible: boolean;
  evalWindow: string;
  metrics: unknown;
}

export interface SeriesConfigRow {
  config: StrategyConfig;
  filterFidelity: string;
  train: WindowStats | null;
  test: WindowStats | null;
}

export interface RawConfigCell extends StrategyConfig {
  filterFidelity: string;
  evalWindow: string;
  metrics: unknown;
}

export function configKey(c: StrategyConfig): string {
  return [c.variant, c.stopStrategy, filterKey(c), c.entryToggles].join(' ');
}

/** One row per configuration, train beside test; all-null metrics keep their row. */
export function mergeConfigRows(cells: RawConfigCell[]): SeriesConfigRow[] {
  const rows = new Map<string, SeriesConfigRow>();
  for (const { filterFidelity, evalWindow, metrics, ...config } of cells) {
    const key = configKey(config);
    const row = rows.get(key) ?? { config, filterFidelity, train: null, test: null };
    if (evalWindow === 'train') row.train = parseMetrics(metrics);
    if (evalWindow === 'test') row.test = parseMetrics(metrics);
    rows.set(key, row);
  }
  return [...rows.values()];
}

export function seriesKey(symbol: string, interval: string): string {
  return `${symbol}:${interval}`;
}

/** Splits at the last colon, because a storage symbol (XYZ:GOLD) may hold one itself. */
export function splitSeriesKey(key: string): { symbol: string; interval: string } {
  const at = key.lastIndexOf(':');
  return { symbol: key.slice(0, at), interval: key.slice(at + 1) };
}

/** Puts a series' train and test cells on one row; a series with only null metrics still gets its row. */
export function mergeInstrumentRows(cells: RawInstrumentCell[]): InstrumentRow[] {
  const rows = new Map<string, InstrumentRow>();
  for (const { evalWindow, metrics, ...series } of cells) {
    const key = seriesKey(series.symbol, series.interval);
    const row = rows.get(key) ?? { ...series, train: null, test: null };
    if (evalWindow === 'train') row.train = parseMetrics(metrics);
    if (evalWindow === 'test') row.test = parseMetrics(metrics);
    rows.set(key, row);
  }
  return [...rows.values()];
}

export function inScope(row: InstrumentRow, scope: Scope): boolean {
  return (
    (scope.interval === 'all' || row.interval === scope.interval) &&
    (scope.tier === 'all' || row.tier === scope.tier) &&
    (scope.eligible === 'all' || row.capitalEligible)
  );
}

export function poolWindow(rows: InstrumentRow[], window: 'train' | 'test'): PooledStats | null {
  return pool(
    rows.flatMap((row) => {
      const stats = row[window];
      if (stats === null) return [];
      return [{ series: seriesKey(row.symbol, row.interval), ...stats }];
    }),
  );
}

/** Mirrors _scope_matches in devops/scripts/run_selection.py. */
export function selectionScopeMatches(
  level: string,
  scopeKey: string,
  series: { symbol: string; interval: string; family: string; clusterId: string },
): boolean {
  switch (level) {
    case 'L0':
    case 'L1':
      return true;
    case 'L2':
      return series.interval === scopeKey;
    case 'L3':
      return series.family === scopeKey;
    case 'L4':
      return series.clusterId === scopeKey;
    case 'L5':
      return seriesKey(series.symbol, series.interval) === scopeKey;
    default:
      return false;
  }
}

/**
 * Rebuilds the pools behind each stored row as run_selection.py built them: the
 * capital-eligible series in scope whose train cell has enough trades and a PF,
 * and the test cells of those same series. L5 is one series, so it gets no pool.
 */
export function buildSelectionRows(stored: StoredSelection[], cells: SelectionCell[]): SelectionRow[] {
  const byRow = new Map<string, SelectionCell[]>();
  for (const cell of cells) {
    if (!cell.capitalEligible || !selectionScopeMatches(cell.level, cell.scopeKey, cell)) continue;
    const key = `${cell.level}|${cell.scopeKey}`;
    const list = byRow.get(key);
    if (list) list.push(cell);
    else byRow.set(key, [cell]);
  }

  const rows = stored.map((row): SelectionRow => {
    if (row.level === 'L5') {
      return { ...row, trainPool: null, testPool: null, scopeSeriesCount: 1, testUnderlyings: null };
    }

    const inRow = (byRow.get(`${row.level}|${row.scopeKey}`) ?? []).map((cell) => ({
      series: seriesKey(cell.symbol, cell.interval),
      underlying: cell.underlying,
      evalWindow: cell.evalWindow,
      stats: parseMetrics(cell.metrics),
    }));
    const contributors = new Set(
      inRow
        .filter(
          (c) =>
            c.evalWindow === 'train' && c.stats !== null && c.stats.trades >= MIN_TRADES && c.stats.profitFactor !== null,
        )
        .map((c) => c.series),
    );
    const pooledCells = (evalWindow: string) =>
      inRow.flatMap((c) =>
        c.evalWindow === evalWindow && c.stats !== null && contributors.has(c.series)
          ? [{ series: c.series, underlying: c.underlying, ...c.stats }]
          : [],
      );
    const testCells = pooledCells('test');

    return {
      ...row,
      trainPool: pool(pooledCells('train')),
      testPool: pool(testCells),
      testUnderlyings: testCells.length === 0 ? null : new Set(testCells.map((c) => c.underlying)).size,
      scopeSeriesCount: new Set(inRow.map((c) => c.series)).size,
    };
  });

  return rows.sort((a, b) => a.level.localeCompare(b.level) || a.scopeKey.localeCompare(b.scopeKey));
}

/** Whether a pool recomputed on read agrees with the stored profit factor to 3 decimals. */
export function reproducesStored(recomputed: PooledStats | null, stored: number | null): boolean {
  const value = recomputed?.profitFactor ?? null;
  if (value === null || stored === null) return value === stored;
  return value.toFixed(3) === stored.toFixed(3);
}

/**
 * Concentration of a row's recomputed pool; null when there is nothing to judge
 * (L5, an empty pool, or a pool that does not reproduce the stored figure).
 */
export function selectionConcentration(row: SelectionRow, window: 'train' | 'test'): ConcentrationStatus | null {
  const pooled = window === 'train' ? row.trainPool : row.testPool;
  if (pooled === null || !reproducesStored(pooled, row[window].profitFactor)) return null;
  return concentrationStatus(pooled.topShare, row.scopeSeriesCount);
}

/** How many selected rows (every level but the unselected L0) breach the guard on train. */
export function trainBreaches(rows: SelectionRow[]): { breaching: number; selected: number } {
  const selected = rows.filter((r) => r.level !== 'L0');
  return {
    breaching: selected.filter((r) => selectionConcentration(r, 'train') === 'breach').length,
    selected: selected.length,
  };
}

/** What the pooled summary may say about the selection table's L0 row. */
export function l0Note(
  config: StrategyConfig,
  scope: Scope,
  rows: InstrumentRow[],
): 'differs' | 'not-comparable' | null {
  if (!isShipped(config)) return null;
  if (scope.interval !== 'all' || scope.tier !== 'all' || scope.eligible !== 'yes') return 'not-comparable';
  return rows.some((r) => (r.train?.trades ?? 0) < MIN_TRADES) ? 'differs' : null;
}

export function seriesHref(symbol: string, interval: string, runId: number): string {
  return `/backtests/${encodeURIComponent(symbol)}/${encodeURIComponent(interval)}?run=${runId}`;
}

export function chartHref(symbol: string, interval: string): string {
  return `/charts?${new URLSearchParams({ symbol, interval })}`;
}

/** A dynamic route segment as typed (XYZ%3AGOLD becomes XYZ:GOLD); null when it cannot name a series. */
export function decodeSegment(segment: string): string | null {
  try {
    const value = decodeURIComponent(segment);
    // Postgres rejects a NUL byte in text, which would surface as a 500.
    return value.includes('\0') ? null : value;
  } catch {
    return null;
  }
}
