import Link from 'next/link';
import { filterKey } from '@/lib/backtests/config';
import { concentrationStatus, GATE_PROFIT_FACTOR, MIN_TRADES } from '@/lib/backtests/stats';
import { reproducesStored, seriesHref, splitSeriesKey, type SelectionRow } from '@/lib/backtests/rows';
import { ConcentrationBadge } from './ConcentrationBadge';
import { DASH, fmtPf, fmtShare, LINK, ROW_HEADER, TABLE, TABLE_WRAPPER, TD, TD_NUM, TH, TH_NUM } from './format';
import { PfCell } from './PfCell';

const LEVELS: Record<string, string> = {
  L0: 'shipped, not selected',
  L1: 'one for everything',
  L2: 'per interval',
  L3: 'per family',
  L4: 'per cluster',
  L5: 'per series',
};

function Concentration({ row }: { row: SelectionRow }) {
  if (row.level === 'L5') return <>single series</>;
  if (!reproducesStored(row.testPool, row.test.profitFactor)) return <>not reproducible</>;

  const pooled = row.testPool;
  if (pooled === null) return <>no trades</>;

  const exTop = pooled.seriesCount < 2 ? DASH : (pooled.exTopProfitFactor?.toFixed(2) ?? 'no losses');
  return (
    <>
      <ConcentrationBadge status={concentrationStatus(pooled.topShare, row.scopeSeriesCount)} />{' '}
      {pooled.topSeries ?? DASH} {fmtShare(pooled.topShare)}, PF without it {exTop}
    </>
  );
}

export function SelectionTable({ rows, runId }: { rows: SelectionRow[]; runId: number }) {
  const shipped = rows.find((r) => r.level === 'L0');

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-base font-semibold">What selection picked</h2>
      <ul className="list-disc pl-5 text-sm text-slate-400">
        <li>These rows predate the concentration guard. Concentration is computed on read, on the test window.</li>
        {shipped?.trainPool && (
          <li>
            L0 is the shipped configuration pooled over the {shipped.trainPool.seriesCount} series with at least{' '}
            {MIN_TRADES} train trades, out of {shipped.scopeSeriesCount} capital-eligible series. A pooled summary of the
            same configuration over all {shipped.scopeSeriesCount} therefore differs.
          </li>
        )}
        <li>&quot;Test PF ≥ {GATE_PROFIT_FACTOR}&quot; has no trade-count condition, so read it with the test n.</li>
      </ul>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-400">Selection has not been run for this backtest run.</p>
      ) : (
        <div className={TABLE_WRAPPER}>
          <table className={TABLE}>
            <thead>
              <tr>
                {['Level', 'Scope', 'Variant', 'Stop', 'Filter', 'Toggles'].map((label) => (
                  <th key={label} scope="col" className={TH}>
                    {label}
                  </th>
                ))}
                {['Train PF', 'Test PF', 'Series train / test', 'Train minus test PF', 'Candidates'].map((label) => (
                  <th key={label} scope="col" className={TH_NUM}>
                    {label}
                  </th>
                ))}
                <th scope="col" className={TH}>
                  Test PF ≥ {GATE_PROFIT_FACTOR}
                </th>
                <th scope="col" className={TH}>
                  Test concentration
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const series = row.level === 'L5' ? splitSeriesKey(row.scopeKey) : null;
                return (
                  <tr key={`${row.level}|${row.scopeKey}`} className="hover:bg-slate-900/60">
                    <th scope="row" className={ROW_HEADER}>
                      {row.level} <span className="font-normal text-slate-500">{LEVELS[row.level]}</span>
                    </th>
                    <td className={TD}>
                      {series ? (
                        <Link className={LINK} href={seriesHref(series.symbol, series.interval, runId)}>
                          {series.symbol} {series.interval}
                        </Link>
                      ) : row.scopeKey === '*' ? (
                        'all'
                      ) : (
                        row.scopeKey
                      )}
                    </td>
                    <td className={TD}>{row.config.variant}</td>
                    <td className={TD}>{row.config.stopStrategy}</td>
                    <td className={TD}>{filterKey(row.config)}</td>
                    <td className={TD}>{row.config.entryToggles}</td>
                    <PfCell stats={row.train} column="train" />
                    <PfCell stats={row.test} column="test" />
                    <td className={TD_NUM}>
                      {row.train.series ?? DASH} / {row.test.series ?? DASH}
                    </td>
                    <td className={TD_NUM}>{fmtPf(row.gap)}</td>
                    <td className={TD_NUM}>{row.candidates.toLocaleString('en-US')}</td>
                    <td className={TD}>{row.testPfAtLeastGate ? 'yes' : 'no'}</td>
                    <td className={TD}>
                      <Concentration row={row} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
