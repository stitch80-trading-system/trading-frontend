import Link from 'next/link';
import { filterKey } from '@/lib/backtests/config';
import { GATE_PROFIT_FACTOR, MIN_TRADES } from '@/lib/backtests/stats';
import {
  selectionConcentration,
  seriesHref,
  splitSeriesKey,
  trainBreaches,
  type SelectionRow,
} from '@/lib/backtests/rows';
import { ConcentrationBadge } from './ConcentrationBadge';
import { DASH, fmtShare, LINK } from './format';
import { PfCell } from './PfCell';

const LEVELS: Record<string, string> = {
  L0: 'shipped, not selected',
  L1: 'one for everything',
  L2: 'per interval',
  L3: 'per family',
  L4: 'per cluster',
  L5: 'per series',
};

// Tighter than the shared cell styles, and free to wrap: this table has to fit 1440 px.
const TABLE = 'w-full border-collapse text-xs tabular-nums';
const TH =
  'sticky top-0 z-10 border-b border-slate-700 bg-slate-900 px-2 py-2 text-left align-bottom font-medium uppercase tracking-wide text-slate-400';
const TD = 'border-b border-slate-800/70 px-2 py-1.5 text-left align-top';
const SUB = 'block text-slate-500';

/** The series that holds most of a pool's gross profit, and what is left without it. */
function TopSeries({ row, window }: { row: SelectionRow; window: 'train' | 'test' }) {
  if (row.level === 'L5') return <>single series</>;

  const pooled = window === 'train' ? row.trainPool : row.testPool;
  const status = selectionConcentration(row, window);
  if (pooled === null && row[window].profitFactor === null) return <>no trades</>;
  if (pooled === null || status === null) return <>not reproducible</>;

  const exTop = pooled.seriesCount < 2 ? DASH : (pooled.exTopProfitFactor?.toFixed(2) ?? 'no losses');
  return (
    <>
      <span className="block whitespace-nowrap">
        <ConcentrationBadge status={status} /> {fmtShare(pooled.topShare)} {pooled.topSeries ?? DASH}
      </span>
      <span className={SUB}>PF without it {exTop}</span>
    </>
  );
}

function Notes({ rows }: { rows: SelectionRow[] }) {
  const shipped = rows.find((r) => r.level === 'L0');
  const { breaching, selected } = trainBreaches(rows);

  return (
    <ul className="list-disc pl-5 text-sm text-slate-400">
      <li>Concentration is computed on read, for the train and the test pool.</li>
      {breaching > 0 && (
        <li>
          The concentration guard acts on the train window. {breaching} of the {selected} selected rows{' '}
          {breaching === 1 ? 'breaches' : 'breach'} it there, so selection with the guard on would not have picked{' '}
          {breaching === 1 ? 'it' : 'them'}.
        </li>
      )}
      {shipped?.trainPool && shipped.trainPool.seriesCount < shipped.scopeSeriesCount && (
        <li>
          L0 is the shipped configuration pooled over the {shipped.trainPool.seriesCount} series with at least{' '}
          {MIN_TRADES} train trades, out of {shipped.scopeSeriesCount} capital-eligible series. A pooled summary of the
          same configuration over all {shipped.scopeSeriesCount} therefore differs.
        </li>
      )}
      <li>
        &quot;Verified&quot; means test PF ≥ {GATE_PROFIT_FACTOR} on at least {MIN_TRADES} test trades, where an underlying
        listed on several venues counts only its busiest listing.
      </li>
      <li>
        &quot;Qualifying train cells&quot; counts the configuration × series cells that passed the training guards, not
        the configurations tried.
      </li>
    </ul>
  );
}

export function SelectionTable({ rows, runId }: { rows: SelectionRow[]; runId: number }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-base font-semibold">What selection picked</h2>
      <Notes rows={rows} />
      {rows.length === 0 ? (
        <p className="text-sm text-slate-400">Selection has not been run for this backtest run.</p>
      ) : (
        <div className="max-h-[70vh] overflow-auto rounded border border-slate-800">
          <table className={TABLE}>
            <caption className="sr-only">Selected configurations, ordered by level and scope</caption>
            <thead>
              <tr>
                {[
                  'Level',
                  'Scope',
                  'Configuration',
                  'Train PF',
                  'Train top series',
                  'Test PF',
                  'Test top series',
                  'Series train / test',
                  'Verified',
                  'Qualifying train cells',
                ].map((label) => (
                  <th key={label} scope="col" className={TH}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const series = row.level === 'L5' ? splitSeriesKey(row.scopeKey) : null;
                const testStatus = selectionConcentration(row, 'test');
                const testSeries = row.test.series ?? row.testPool?.seriesCount ?? 1;
                return (
                  <tr key={`${row.level}|${row.scopeKey}`} className="hover:bg-slate-900/60">
                    <th scope="row" className={`${TD} font-medium`}>
                      {row.level} <span className={`${SUB} font-normal`}>{LEVELS[row.level]}</span>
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
                    <td className={TD}>
                      <span className="block whitespace-nowrap">
                        {row.config.variant} · {row.config.stopStrategy}
                      </span>
                      <span className="block whitespace-nowrap">
                        {filterKey(row.config)} · {row.config.entryToggles}
                      </span>
                    </td>
                    <PfCell stats={row.train} column="train" />
                    <td className={`${TD} text-slate-400`}>
                      <TopSeries row={row} window="train" />
                    </td>
                    <PfCell
                      stats={row.test}
                      column="test"
                      pooled={{ seriesCount: testSeries, status: testStatus ?? 'not_applicable' }}
                    />
                    <td className={TD}>
                      <TopSeries row={row} window="test" />
                    </td>
                    <td className={TD}>
                      {row.train.series ?? DASH} / {row.test.series ?? DASH}
                      {row.testUnderlyings !== null && row.testUnderlyings < (row.testPool?.seriesCount ?? 0) && (
                        <span className={SUB}>{row.testUnderlyings} {row.testUnderlyings === 1 ? 'underlying' : 'underlyings'}</span>
                      )}
                    </td>
                    <td className={TD}>{row.overridesVerified ? 'yes' : 'no'}</td>
                    <td className={TD}>{row.level === 'L0' ? DASH : row.candidates.toLocaleString('en-US')}</td>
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
