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
  value: number;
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
}

export interface Gap {
  afterTime: number; // epoch seconds
  beforeTime: number; // epoch seconds
  missingBars: number;
}

export interface Quality {
  gaps: Gap[];
  flatBars: number[]; // epoch seconds of bars where high === low
}

export interface SeriesSummary {
  symbol: string;
  interval: string;
  barCount: number;
  firstTime: number; // epoch seconds
  lastTime: number; // epoch seconds
  hasAdx: boolean;
}

export interface SeriesResponse {
  series: SeriesSummary[];
}

export interface CandlesResponse {
  symbol: string;
  interval: string;
  source: string;
  stepSeconds: number | null; // null when the interval string couldn't be parsed
  hasAdx: boolean;
  barCount: number;
  candles: Candle[];
  indicators: Indicators;
  signals: Signal[];
  quality: Quality;
}

export interface ApiErrorResponse {
  error: string;
}
