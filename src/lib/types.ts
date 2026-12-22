/**
 * Shared API response types for the chart viewer backend. These mirror the
 * JSON shapes returned by /api/series and /api/candles exactly — the chart
 * UI agent codes against these types (and the response shapes) directly.
 */

export interface Candle {
  time: number; // epoch seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface IndicatorPoint {
  time: number; // epoch seconds
  // Omitted for a mid-series hole: a whitespace point with no value, so the
  // chart renders a visible break instead of connecting a straight line
  // across it. See toIndicatorPoints in src/lib/queries.ts.
  value?: number;
}

export interface Indicators {
  ema34High: IndicatorPoint[];
  ema34Close: IndicatorPoint[];
  ema34Low: IndicatorPoint[];
  ema8: IndicatorPoint[];
  ema21: IndicatorPoint[];
  adx: IndicatorPoint[];
}

export type SignalDirection = 'BUY' | 'SELL';

export interface Signal {
  time: number; // epoch seconds
  signal: SignalDirection;
  signalType: string | null;
  price: number; // that bar's close
  slPrice: number | null;
  slPct: number | null;
  slStrategy: string | null;
  tp1: number | null;
  tp2: number | null;
  tp3: number | null;
}

export interface Gap {
  afterTime: number; // epoch seconds
  beforeTime: number; // epoch seconds
  missingBars: number;
  // Weekend absences are expected for proxy (Yahoo daily) series and must
  // never inflate the "clean" signal the same way a genuine gap does — see
  // classifyGap in gaps.ts. Optional because detectGaps itself never sets
  // this (it stays provenance-blind); only the classification step in
  // queries.ts does, gated on data_source === 'proxy'. Every Gap inside an
  // API response's Quality.gaps is fully classified by the time it leaves
  // fetchCandles — 'other' unconditionally for venue/unknown/mixed.
  kind?: 'weekend' | 'other';
}

export interface Quality {
  gaps: Gap[];
  flatBars: number[]; // epoch seconds of bars where high === low
  // 'unsupported-interval' when the interval string couldn't be parsed into
  // a step size, so detectGaps never ran — gaps must not be reported as
  // empty/clean in that case, they're simply unchecked.
  gapCheck: 'ok' | 'unsupported-interval';
  // One entry per indicator with at least one mid-series null (a hole, as
  // opposed to leading/trailing warm-up nulls, which are dropped and never
  // counted here). Empty array when every indicator is hole-free.
  indicatorHoles: { name: string; count: number }[];
}

/**
 * Provenance of the underlying bars, from the `data_source` column on the
 * enriched_klines tables. `'venue'` is a real exchange feed and may gate
 * capital; `'proxy'` is Yahoo daily data (Tier B) and must NEVER gate
 * capital. `'unknown'` covers NULL and any unrecognised value — deliberately
 * not folded into `'venue'`, mirroring the engine, where absent provenance
 * also maps to `"unknown"` rather than defaulting to `"venue"`. `'mixed'`
 * means more than one of these values was present across the rows a
 * response covers.
 */
export type DataSource = 'venue' | 'proxy' | 'unknown' | 'mixed';

export type Venue = 'binance' | 'hyperliquid' | 'yahoo';

/** One enabled (symbol, interval) from the instrument registry (active_universe). */
export interface SeriesSummary {
  symbol: string;
  interval: string;
  venue: Venue;
  clusterId: string;
  displayName: string;
  tier: 'A' | 'B' | 'C';
  mayGateCapital: boolean;
  barCount: number; // as recorded in the registry, not counted from the klines tables
}

export interface SeriesResponse {
  series: SeriesSummary[];
}

export interface CandlesResponse {
  symbol: string;
  interval: string;
  source: string;
  dataSource: DataSource;
  stepSeconds: number | null; // null when the interval string couldn't be parsed
  hasAdx: boolean;
  barCount: number; // rows actually returned (after `limit`)
  totalBars: number; // rows matching symbol/interval/from/to before `limit` was applied
  truncated: boolean; // true when totalBars > barCount — the response covers only part of the series
  candles: Candle[];
  indicators: Indicators;
  signals: Signal[];
  quality: Quality;
}

export interface ApiErrorResponse {
  error: string;
}
