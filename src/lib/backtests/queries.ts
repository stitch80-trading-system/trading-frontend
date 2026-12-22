import { getPool } from '../db';
import type { Scope, StrategyConfig } from './config';
import {
  buildSelectionRows,
  inScope,
  mergeConfigRows,
  mergeInstrumentRows,
  type InstrumentRow,
  type RawConfigCell,
  type RawInstrumentCell,
  type SelectionCell,
  type SelectionRow,
  type SeriesConfigRow,
} from './rows';
import { parseMetrics, type WindowStats } from './stats';

export type { InstrumentRow, SelectionRow, SeriesConfigRow };

export interface RunSummary {
  id: number;
  runUid: string;
  startedAt: string;
  splitDate: string | null;
  gitSha: string | null;
  universeVersionId: number | null;
  registryStore: string;
}

/** Dates are formatted in SQL so node-postgres cannot shift them into local time. */
export async function fetchRuns(): Promise<RunSummary[]> {
  const { rows } = await getPool().query<RunSummary>(
    `SELECT id, run_uid AS "runUid",
       to_char(started_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI "UTC"') AS "startedAt",
       split_date::text AS "splitDate", git_sha AS "gitSha",
       universe_version_id AS "universeVersionId", registry_store AS "registryStore"
     FROM backtest_run
     ORDER BY started_at DESC, id DESC`,
  );
  return rows;
}

/** The run's own universe version ($2), or the active one for a run that recorded none. */
const UNIVERSE_VERSION = `COALESCE($2::int, (SELECT id FROM universe_version WHERE status = 'active'))`;

/**
 * Every query on backtest_result starts from universe_member and probes by
 * symbol; filtering by configuration alone scans the whole table. The COALESCE
 * expressions must match backtest_result_cell_uq exactly for it to be used.
 */
export async function fetchConfigAcrossSeries(
  run: RunSummary,
  config: StrategyConfig,
  scope: Scope,
): Promise<InstrumentRow[]> {
  const { rows } = await getPool().query<RawInstrumentCell>(
    `SELECT l.storage_symbol AS symbol, um."interval" AS "interval", l.venue, i.cluster_id AS "clusterId",
       i.underlying, r.tier, r.capital_eligible AS "capitalEligible", r.costs_modelled AS "costsModelled",
       r.eval_window AS "evalWindow", r.metrics
     FROM universe_member um
     JOIN listing l ON l.id = um.listing_id
     JOIN instrument i ON i.id = l.instrument_id
     JOIN LATERAL (
       SELECT eval_window, metrics, tier, capital_eligible, costs_modelled FROM backtest_result r
       WHERE r.run_id = $1 AND r.symbol = l.storage_symbol AND r."interval" = um."interval" AND r.variant = $3
         AND r.stop_strategy = $4 AND r.filter_mode = $5
         AND COALESCE(r.filter_threshold, '-1.0'::numeric::double precision) = $6 AND r.entry_toggles = $7
         AND r.eval_window IN ('train','test') AND COALESCE(r.signal_type, '*'::text) = '*'
     ) r ON true
     WHERE um.version_id = ${UNIVERSE_VERSION}`,
    [
      run.id,
      run.universeVersionId,
      config.variant,
      config.stopStrategy,
      config.filterMode,
      config.filterThreshold ?? -1,
      config.entryToggles,
    ],
  );
  return mergeInstrumentRows(rows).filter((row) => inScope(row, scope));
}

interface StoredSelectionRecord {
  level: string;
  scopeKey: string;
  variant: string;
  stopStrategy: string;
  filterMode: string;
  filterThreshold: number | null;
  entryToggles: string;
  trainTrades: number;
  trainProfitFactor: number | null;
  trainSeries: number | null;
  testTrades: number;
  testProfitFactor: number | null;
  testSeries: number | null;
  gap: number | null;
  candidates: number;
  overridesVerified: boolean;
}

export async function fetchSelection(run: RunSummary): Promise<SelectionRow[]> {
  const pool = getPool();
  const [stored, cells] = await Promise.all([
    pool.query<StoredSelectionRecord>(
      `SELECT granularity_level AS level, scope_key AS "scopeKey", variant, stop_strategy AS "stopStrategy",
         filter_mode AS "filterMode", filter_threshold AS "filterThreshold", entry_toggles AS "entryToggles",
         train_trades AS "trainTrades", train_profit_factor AS "trainProfitFactor",
         train_series_count AS "trainSeries", test_trades AS "testTrades",
         test_profit_factor AS "testProfitFactor", test_series_count AS "testSeries",
         train_test_gap AS gap, candidates_considered AS candidates, overrides_verified AS "overridesVerified"
       FROM instrument_best_config
       WHERE run_id = $1`,
      [run.id],
    ),
    pool.query<SelectionCell>(
      `SELECT c.granularity_level AS level, c.scope_key AS "scopeKey", l.storage_symbol AS symbol,
         um."interval" AS "interval", i.family, i.cluster_id AS "clusterId",
         i.underlying, r.capital_eligible AS "capitalEligible", r.eval_window AS "evalWindow", r.metrics
       FROM instrument_best_config c
       JOIN universe_member um ON um.version_id = ${UNIVERSE_VERSION}
       JOIN listing l ON l.id = um.listing_id
       JOIN instrument i ON i.id = l.instrument_id
       JOIN LATERAL (
         SELECT eval_window, metrics, capital_eligible FROM backtest_result r
         WHERE r.run_id = $1 AND r.symbol = l.storage_symbol AND r."interval" = um."interval" AND r.variant = c.variant
           AND r.stop_strategy = c.stop_strategy AND r.filter_mode = c.filter_mode
           AND COALESCE(r.filter_threshold, '-1.0'::numeric::double precision)
             = COALESCE(c.filter_threshold, '-1.0'::numeric::double precision)
           AND r.entry_toggles = c.entry_toggles
           AND r.eval_window IN ('train','test') AND COALESCE(r.signal_type, '*'::text) = '*'
       ) r ON true
       WHERE c.run_id = $1 AND c.granularity_level <> 'L5'`,
      [run.id, run.universeVersionId],
    ),
  ]);

  return buildSelectionRows(
    stored.rows.map((r) => ({
      level: r.level,
      scopeKey: r.scopeKey,
      config: {
        variant: r.variant,
        stopStrategy: r.stopStrategy,
        filterMode: r.filterMode,
        filterThreshold: r.filterThreshold,
        entryToggles: r.entryToggles,
      },
      train: { trades: r.trainTrades, profitFactor: r.trainProfitFactor, series: r.trainSeries },
      test: { trades: r.testTrades, profitFactor: r.testProfitFactor, series: r.testSeries },
      gap: r.gap,
      candidates: r.candidates,
      overridesVerified: r.overridesVerified,
    })),
    cells.rows,
  );
}

export interface SeriesInfo {
  symbol: string;
  interval: string;
  venue: string;
  clusterId: string;
  displayName: string;
  tier: string;
  capitalEligible: boolean;
  costsModelled: boolean;
}

/** null when the run's universe has no such series, or the run has no results for it. */
export async function fetchSeriesInfo(run: RunSummary, symbol: string, interval: string): Promise<SeriesInfo | null> {
  const { rows } = await getPool().query<SeriesInfo>(
    `SELECT l.storage_symbol AS symbol, um."interval" AS "interval", l.venue, i.cluster_id AS "clusterId",
       i.display_name AS "displayName", r.tier, r.capital_eligible AS "capitalEligible",
       r.costs_modelled AS "costsModelled"
     FROM universe_member um
     JOIN listing l ON l.id = um.listing_id
     JOIN instrument i ON i.id = l.instrument_id
     JOIN LATERAL (
       SELECT tier, capital_eligible, costs_modelled FROM backtest_result r
       WHERE r.run_id = $1 AND r.symbol = l.storage_symbol AND r."interval" = um."interval"
       LIMIT 1
     ) r ON true
     WHERE um.version_id = ${UNIVERSE_VERSION} AND l.storage_symbol = $3 AND um."interval" = $4`,
    [run.id, run.universeVersionId, symbol, interval],
  );
  return rows[0] ?? null;
}

export async function fetchSeriesConfigs(
  runId: number,
  symbol: string,
  interval: string,
  variant: string,
): Promise<SeriesConfigRow[]> {
  const { rows } = await getPool().query<RawConfigCell>(
    `SELECT variant, stop_strategy AS "stopStrategy", filter_mode AS "filterMode",
       filter_threshold AS "filterThreshold", entry_toggles AS "entryToggles",
       filter_fidelity AS "filterFidelity", eval_window AS "evalWindow", metrics
     FROM backtest_result
     WHERE run_id = $1 AND symbol = $2 AND "interval" = $3 AND variant = $4
       AND eval_window IN ('train','test') AND signal_type IS NULL`,
    [runId, symbol, interval, variant],
  );
  return mergeConfigRows(rows);
}

export interface AttributionRow {
  signalType: string;
  stats: WindowStats | null;
}

/** Signal-type rows exist only for the full window. */
export async function fetchAttribution(
  runId: number,
  symbol: string,
  interval: string,
  config: StrategyConfig,
): Promise<AttributionRow[]> {
  const { rows } = await getPool().query<{ signalType: string; metrics: unknown }>(
    `SELECT signal_type AS "signalType", metrics
     FROM backtest_result
     WHERE run_id = $1 AND symbol = $2 AND "interval" = $3 AND variant = $4 AND stop_strategy = $5
       AND filter_mode = $6 AND COALESCE(filter_threshold, '-1.0'::numeric::double precision) = $7
       AND entry_toggles = $8 AND eval_window = 'full' AND signal_type IS NOT NULL
     ORDER BY signal_type`,
    [
      runId,
      symbol,
      interval,
      config.variant,
      config.stopStrategy,
      config.filterMode,
      config.filterThreshold ?? -1,
      config.entryToggles,
    ],
  );
  return rows.map((r) => ({ signalType: r.signalType, stats: parseMetrics(r.metrics) }));
}
