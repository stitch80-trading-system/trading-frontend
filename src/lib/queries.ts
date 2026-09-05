import { getPool } from './db';
import { detectGaps, findFlatBars } from './gaps';
import { intervalToSeconds } from './intervals';
import { SOURCES, type Source } from './sources';
import type {
  Candle,
  CandlesResponse,
  Indicators,
  IndicatorPoint,
  Signal,
  SeriesSummary,
} from './types';

interface SeriesSummaryRow {
  symbol: string;
  interval: string;
  bar_count: number;
  first_time: number;
  last_time: number;
  has_adx: boolean;
}

/**
 * One row per distinct (symbol, interval) in `source`, ordered by symbol then
 * interval. Deliberately a single GROUP BY query rather than one query per
 * series.
 *
 * `table` always comes from the SOURCES map (see sources.ts) — `source` is a
 * validated key by the time it reaches this function, never a raw string, so
 * interpolating the looked-up table name here is safe.
 */
export async function fetchSeriesSummary(source: Source): Promise<SeriesSummary[]> {
  const table = SOURCES[source];

  const { rows } = await getPool().query<SeriesSummaryRow>(`
    SELECT
      symbol,
      interval,
      count(*) AS bar_count,
      EXTRACT(EPOCH FROM min(open_time))::bigint AS first_time,
      EXTRACT(EPOCH FROM max(open_time))::bigint AS last_time,
      count(adx) > 0 AS has_adx
    FROM ${table}
    GROUP BY symbol, interval
    ORDER BY symbol, interval
  `);

  return rows.map((row) => ({
    symbol: row.symbol,
    interval: row.interval,
    barCount: row.bar_count,
    firstTime: row.first_time,
    lastTime: row.last_time,
    hasAdx: row.has_adx,
  }));
}

interface CandleRow {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  base_volume: number;
  ema_34_high: number | null;
  ema_34_close: number | null;
  ema_34_low: number | null;
  ema_8: number | null;
  ema_21: number | null;
  adx: number | null;
  ew_signal: string | null;
  ew_signal_type: string | null;
  ew_sl_strategy: string | null;
  ew_sl_pct: number | null;
  ew_sl_price: number | null;
  ew_tp1_price: number | null;
  ew_tp2_price: number | null;
  ew_tp3_price: number | null;
}

export interface CandleQueryParams {
  source: Source;
  symbol: string;
  interval: string;
  /** Inclusive lower bound, epoch seconds. Omitted (null) means unbounded. */
  from: number | null;
  /** Inclusive upper bound, epoch seconds. Omitted (null) means unbounded. */
  to: number | null;
  /** Already clamped to [1, 20000] by the caller; default 6000. */
  limit: number;
}

/** Builds one indicator's point series, dropping null (warm-up) values entirely. */
function toIndicatorPoints(
  rows: CandleRow[],
  select: (row: CandleRow) => number | null
): IndicatorPoint[] {
  const points: IndicatorPoint[] = [];
  for (const row of rows) {
    const value = select(row);
    if (value !== null) {
      points.push({ time: row.time, value });
    }
  }
  return points;
}

/**
 * Fetches every column needed for the chart in a single query, then derives
 * candles, indicators, signals and data-quality info from that one result
 * set in JS — deliberately not four separate queries.
 *
 * An unknown symbol/interval is not an error: the query simply returns zero
 * rows and this function produces the normal shape with empty arrays.
 */
export async function fetchCandles(params: CandleQueryParams): Promise<CandlesResponse> {
  const { source, symbol, interval, from, to, limit } = params;
  const table = SOURCES[source];
  const stepSeconds = intervalToSeconds(interval);

  const { rows } = await getPool().query<CandleRow>(
    `
    SELECT
      time, open, high, low, close, base_volume,
      ema_34_high, ema_34_close, ema_34_low, ema_8, ema_21, adx,
      ew_signal, ew_signal_type, ew_sl_strategy, ew_sl_pct, ew_sl_price,
      ew_tp1_price, ew_tp2_price, ew_tp3_price
    FROM (
      SELECT
        EXTRACT(EPOCH FROM open_time)::bigint AS time,
        open, high, low, close, base_volume,
        ema_34_high, ema_34_close, ema_34_low, ema_8, ema_21, adx,
        ew_signal, ew_signal_type, ew_sl_strategy, ew_sl_pct, ew_sl_price,
        ew_tp1_price, ew_tp2_price, ew_tp3_price
      FROM ${table}
      WHERE symbol = $1
        AND interval = $2
        AND ($3::double precision IS NULL OR open_time >= to_timestamp($3::double precision))
        AND ($4::double precision IS NULL OR open_time <= to_timestamp($4::double precision))
      ORDER BY open_time DESC
      LIMIT $5
    ) AS recent
    ORDER BY time ASC
    `,
    [symbol, interval, from, to, limit]
  );

  const candles: Candle[] = rows.map((row) => ({
    time: row.time,
    open: row.open,
    high: row.high,
    low: row.low,
    close: row.close,
    volume: row.base_volume,
  }));

  const indicators: Indicators = {
    ema34High: toIndicatorPoints(rows, (row) => row.ema_34_high),
    ema34Close: toIndicatorPoints(rows, (row) => row.ema_34_close),
    ema34Low: toIndicatorPoints(rows, (row) => row.ema_34_low),
    ema8: toIndicatorPoints(rows, (row) => row.ema_8),
    ema21: toIndicatorPoints(rows, (row) => row.ema_21),
    adx: toIndicatorPoints(rows, (row) => row.adx),
  };

  // ew_signal only ever holds 'BUY' or 'SELL' (never an exit signal) — see
  // the schema notes in the project docs. Trusted as documented, not
  // re-validated at runtime.
  const signals: Signal[] = rows
    .filter((row) => row.ew_signal !== null)
    .map((row) => ({
      time: row.time,
      signal: row.ew_signal as Signal['signal'],
      signalType: row.ew_signal_type,
      price: row.close,
      slPrice: row.ew_sl_price,
      slPct: row.ew_sl_pct,
      slStrategy: row.ew_sl_strategy,
    }));

  const hasAdx = rows.some((row) => row.adx !== null);
  const times = rows.map((row) => row.time);
  const gaps = stepSeconds !== null ? detectGaps(times, stepSeconds) : [];
  const flatBars = findFlatBars(candles);

  return {
    symbol,
    interval,
    source,
    stepSeconds,
    hasAdx,
    barCount: rows.length,
    candles,
    indicators,
    signals,
    quality: { gaps, flatBars },
  };
}
