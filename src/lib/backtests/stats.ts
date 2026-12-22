/** Mirrors MIN_TRADES and MIN_TEST_TRADES in devops/scripts/run_selection.py — a change there must be made here. */
export const MIN_TRADES = 20;
/** Mirrors TEST_PF_GATE in devops/scripts/run_selection.py — a change there must be made here. */
export const GATE_PROFIT_FACTOR = 1.5;
/** Mirrors MAX_SERIES_GROSS_PROFIT_SHARE in backtest-analyzer/ema_wave/selection.py — a change there must be made here. */
export const MAX_SERIES_GROSS_PROFIT_SHARE = 0.2;

export interface WindowStats {
  trades: number;
  profitFactor: number | null;
  grossProfit: number;
  grossLoss: number;
  returnPct: number | null;
  maxDdPct: number | null;
  winRate: number | null;
}

function finite(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** Reads a `metrics` JSON blob; the whole blob is null for a window with zero trades. */
export function parseMetrics(metrics: unknown): WindowStats | null {
  if (typeof metrics !== 'object' || metrics === null || Array.isArray(metrics)) return null;
  const m = metrics as Record<string, unknown>;

  return {
    trades: finite(m.total) ?? 0,
    profitFactor: finite(m.profit_factor),
    grossProfit: finite(m.gross_profit) ?? 0,
    grossLoss: finite(m.gross_loss) ?? 0,
    returnPct: finite(m.return_pct),
    maxDdPct: finite(m.max_dd_pct),
    winRate: finite(m.win_rate),
  };
}

export type PfKind = 'no-trades' | 'no-losses' | 'noise' | 'usable';

export function classifyPf(s: WindowStats | null): PfKind {
  if (s === null || s.trades === 0) return 'no-trades';
  if (s.trades < MIN_TRADES) return 'noise';
  return s.profitFactor === null ? 'no-losses' : 'usable';
}

function byKey(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

const PF_RANK: Record<PfKind, number> = { usable: 0, 'no-losses': 0, noise: 1, 'no-trades': 2 };

/**
 * Best first: usable results by PF descending, then noise by trade count, then no
 * trades; ties by key. PF never orders noise, which would rank small-sample luck.
 */
export function compareByTest(
  a: { key: string; test: WindowStats | null },
  b: { key: string; test: WindowStats | null },
): number {
  const rank = PF_RANK[classifyPf(a.test)] - PF_RANK[classifyPf(b.test)];
  if (rank !== 0) return rank;

  if (classifyPf(a.test) === 'noise') {
    const trades = b.test!.trades - a.test!.trades;
    if (trades !== 0) return trades;
    return byKey(a.key, b.key);
  }

  const pfA = a.test?.profitFactor ?? null;
  const pfB = b.test?.profitFactor ?? null;
  if (pfA !== pfB) {
    if (pfA === null) return 1;
    if (pfB === null) return -1;
    return pfB - pfA;
  }
  return byKey(a.key, b.key);
}

export interface Contribution {
  series: string;
  trades: number;
  grossProfit: number;
  grossLoss: number;
}

export interface PooledStats {
  trades: number;
  seriesCount: number;
  profitFactor: number | null;
  grossProfit: number;
  grossLoss: number;
  topShare: number | null;
  topSeries: string | null;
  exTopProfitFactor: number | null;
}

function ratio(grossProfit: number, grossLoss: number): number | null {
  return grossLoss > 0 ? grossProfit / grossLoss : null;
}

function sum(values: number[]): number {
  return values.reduce((total, v) => total + v, 0);
}

/** Mirrors pooled_concentration in backtest-analyzer/ema_wave/selection.py, with null for an infinite PF. */
export function pool(c: Contribution[]): PooledStats | null {
  const bySeries = new Map<string, { grossProfit: number; grossLoss: number }>();
  for (const { series, grossProfit, grossLoss } of c) {
    if (grossProfit < 0 || grossLoss < 0) {
      throw new Error(`grossProfit and grossLoss must be non-negative for ${series}, got (${grossProfit}, ${grossLoss})`);
    }
    const prev = bySeries.get(series) ?? { grossProfit: 0, grossLoss: 0 };
    bySeries.set(series, { grossProfit: prev.grossProfit + grossProfit, grossLoss: prev.grossLoss + grossLoss });
  }
  if (bySeries.size === 0) return null;

  const entries = [...bySeries];
  const grossProfit = sum(entries.map(([, s]) => s.grossProfit));
  const grossLoss = sum(entries.map(([, s]) => s.grossLoss));

  let topShare: number | null = null;
  let topSeries: string | null = null;
  let exTopProfitFactor: number | null = null;
  if (grossProfit > 0) {
    for (const [series, s] of entries) {
      const share = s.grossProfit / grossProfit;
      if (topShare === null || share > topShare || (share === topShare && series < topSeries!)) {
        topShare = share;
        topSeries = series;
      }
    }
    if (entries.length > 1) {
      const rest = entries.filter(([series]) => series !== topSeries);
      exTopProfitFactor = ratio(
        sum(rest.map(([, s]) => s.grossProfit)),
        sum(rest.map(([, s]) => s.grossLoss)),
      );
    }
  }

  return {
    trades: sum(c.map((x) => x.trades)),
    seriesCount: bySeries.size,
    profitFactor: ratio(grossProfit, grossLoss),
    grossProfit,
    grossLoss,
    topShare,
    topSeries,
    exTopProfitFactor,
  };
}

export type ConcentrationStatus = 'not_applicable' | 'pass' | 'breach';

// Fewest series for which the share limit is attainable; the tolerance keeps
// exact reciprocals from rounding up (min_series_for_share in selection.py).
const MIN_SERIES_FOR_SHARE = Math.ceil((1 / MAX_SERIES_GROSS_PROFIT_SHARE) * (1 - 1e-12));

export function concentrationStatus(share: number | null, scopeSeriesCount: number): ConcentrationStatus {
  if (scopeSeriesCount < MIN_SERIES_FOR_SHARE) return 'not_applicable';
  return share === null || share <= MAX_SERIES_GROSS_PROFIT_SHARE ? 'pass' : 'breach';
}

/**
 * Whether a PF may be shown as clearing the gate. A pool of several series must
 * also pass concentration: one series could be carrying it.
 */
export function highlightsGate(
  s: WindowStats | null,
  pooled?: { seriesCount: number; status: ConcentrationStatus },
): boolean {
  if (classifyPf(s) !== 'usable' || s!.profitFactor! < GATE_PROFIT_FACTOR) return false;
  return !pooled || pooled.seriesCount <= 1 || pooled.status === 'pass';
}
