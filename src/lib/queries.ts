import { getPool } from './db';
import { classifyGap, detectGaps, findFlatBars } from './gaps';
import { intervalToSeconds } from './intervals';
import { SOURCES, type Source } from './sources';
import type {
  Candle,
  CandlesResponse,
  DataSource,
  Gap,
  Indicators,
  IndicatorPoint,
  Quality,
  Signal,
  SeriesSummary,
} from './types';

/**
 * Postgres's MIN()/MAX() aggregates over a text column ignore NULLs unless
 * every value in the group is NULL (in which case the result is NULL). This
 * file leans on that to detect "more than one data_source value present"
 * cheaply: min/max is a single pass, no DISTINCT sort, and (per the note on
 * fetchSeriesSummary below) this database is known to stall on heavier
 * aggregates. minMaxDataSource mirrors the same computation in JS for
 * fetchCandles, which already has every row in hand and doesn't need a
 * second query to get it.
 */
function minMaxDataSource(values: (string | null)[]): { min: string | null; max: string | null } {
  let min: string | null = null;
  let max: string | null = null;
  for (const value of values) {
    if (value === null) continue;
    if (min === null || value < min) min = value;
    if (max === null || value > max) max = value;
  }
  return { min, max };
}

/**
 * Anything other than the two known values is NOT venue — NULL and any
 * unrecognised string both fall through to 'unknown'. Mirrors the engine,
 * where absent provenance also maps to "unknown" rather than defaulting to
 * "venue".
 */
function normalizeDataSource(value: string | null): 'venue' | 'proxy' | 'unknown' {
  return value === 'venue' || value === 'proxy' ? value : 'unknown';
}

/**
 * Derives one DataSource for a group of rows from the min/max of their raw
 * data_source values: disagreement means more than one distinct value is
 * present, so the group is 'mixed' regardless of what those values are.
 * Agreement — including both NULL, i.e. no data_source recorded at all —
 * means a single value covers the whole group.
 */
function resolveDataSource(min: string | null, max: string | null): DataSource {
  return min !== max ? 'mixed' : normalizeDataSource(min);
}

interface SeriesSummaryRow {
  symbol: string;
  interval: string;
  bar_count: number;
  first_time: number;
  last_time: number;
  has_adx: boolean;
  min_data_source: string | null;
  max_data_source: string | null;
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
      count(adx) > 0 AS has_adx,
      min(data_source) AS min_data_source,
      max(data_source) AS max_data_source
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
    dataSource: resolveDataSource(row.min_data_source, row.max_data_source),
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
  data_source: string | null;
  /**
   * Total rows matching symbol/interval/from/to, *before* `LIMIT` trimmed
   * the result — same value on every row (a `count(*) OVER ()` window
   * function, which the SQL standard evaluates before LIMIT/ORDER BY). See
   * the truncation comment on the query below.
   */
  total_bars: number;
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

/**
 * Builds one indicator's point series. Leading nulls (warm-up, before the
 * indicator has enough history to compute) and trailing nulls are dropped
 * entirely — expected shape, not a data-quality problem. A null *between*
 * two non-null values is different: it's a mid-series hole (e.g. a partial
 * engine re-run that left a stretch unfilled), and dropping it would make
 * Lightweight Charts connect a straight line across the gap — indistinguishable
 * from a calm, unbroken trend. Those are emitted as whitespace points
 * (`{ time }`, no `value`) instead, which the chart renders as a visible
 * break in the line.
 */
function toIndicatorPoints(
  rows: CandleRow[],
  select: (row: CandleRow) => number | null
): IndicatorPoint[] {
  let firstIdx = -1;
  let lastIdx = -1;
  for (let i = 0; i < rows.length; i++) {
    if (select(rows[i]) !== null) {
      if (firstIdx === -1) {
        firstIdx = i;
      }
      lastIdx = i;
    }
  }
  if (firstIdx === -1) {
    return [];
  }

  const points: IndicatorPoint[] = [];
  for (let i = firstIdx; i <= lastIdx; i++) {
    const value = select(rows[i]);
    points.push(value === null ? { time: rows[i].time } : { time: rows[i].time, value });
  }
  return points;
}

/** Number of mid-series whitespace points (holes) in one indicator's series. */
function countHoles(points: IndicatorPoint[]): number {
  return points.filter((point) => point.value === undefined).length;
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
      ew_tp1_price, ew_tp2_price, ew_tp3_price, data_source, total_bars
    FROM (
      SELECT
        EXTRACT(EPOCH FROM open_time)::bigint AS time,
        open, high, low, close, base_volume,
        ema_34_high, ema_34_close, ema_34_low, ema_8, ema_21, adx,
        ew_signal, ew_signal_type, ew_sl_strategy, ew_sl_pct, ew_sl_price,
        ew_tp1_price, ew_tp2_price, ew_tp3_price, data_source,
        -- Total rows matching the filter, computed *before* LIMIT trims the
        -- result: the SQL standard evaluates window functions after
        -- WHERE/GROUP BY/HAVING but before ORDER BY/LIMIT, so this is the
        -- true match count regardless of how small limit is. Lets the
        -- caller tell "this is the whole series" apart from "this is a
        -- truncated window that happens to look clean" (MUST FIX 1).
        count(*) OVER () AS total_bars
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

  const indicatorHoles: Quality['indicatorHoles'] = [];
  for (const [name, points] of Object.entries(indicators) as [keyof Indicators, IndicatorPoint[]][]) {
    const count = countHoles(points);
    if (count > 0) {
      indicatorHoles.push({ name, count });
    }
  }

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
      // EMA Wave is trend-following and exits on an opposite signal or the
      // stop, not a fixed target — it currently writes no TP values, so
      // these are NULL on every signal bar today. Mapped through anyway so
      // the hover chip lights up automatically if the engine ever starts
      // writing them; NULL here is expected, not a bug.
      tp1: row.ew_tp1_price,
      tp2: row.ew_tp2_price,
      tp3: row.ew_tp3_price,
    }));

  const hasAdx = rows.some((row) => row.adx !== null);
  const times = rows.map((row) => row.time);

  // Same mixed/unknown logic as fetchSeriesSummary, computed here in JS
  // across the rows already fetched rather than in a second query — see
  // minMaxDataSource and resolveDataSource above. Computed ahead of `gaps`
  // below because gap classification is gated on it.
  const { min: minDataSource, max: maxDataSource } = minMaxDataSource(rows.map((row) => row.data_source));
  const dataSource = resolveDataSource(minDataSource, maxDataSource);

  // Weekend-vs-genuine classification only ever runs for proxy (Yahoo
  // daily) series. Venue, unknown and mixed all get 'other' unconditionally
  // — no calendar special-casing for real venue feeds, which are 24/7 (see
  // detectGaps' own KDoc warning above, and classifyGap's in gaps.ts).
  const gaps: Gap[] =
    stepSeconds === null
      ? []
      : detectGaps(times, stepSeconds).map((gap) => {
          const kind: 'weekend' | 'other' = dataSource === 'proxy' ? classifyGap(gap, stepSeconds) : 'other';
          return { ...gap, kind };
        });
  const flatBars = findFlatBars(candles);
  // 'unsupported-interval' means detectGaps above never ran — an empty
  // `gaps` array here means "unchecked", not "no gaps found" (MUST FIX 2).
  const gapCheck: Quality['gapCheck'] = stepSeconds === null ? 'unsupported-interval' : 'ok';

  const barCount = rows.length;
  // First row's total_bars is representative of every row (same window-function
  // value throughout); zero rows means zero matches, not "unknown".
  const totalBars = barCount > 0 ? rows[0].total_bars : 0;
  const truncated = totalBars > barCount;

  return {
    symbol,
    interval,
    source,
    dataSource,
    stepSeconds,
    hasAdx,
    barCount,
    totalBars,
    truncated,
    candles,
    indicators,
    signals,
    quality: { gaps, flatBars, gapCheck, indicatorHoles },
  };
}
