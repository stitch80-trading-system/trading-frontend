import { filterKey, isShipped, VARIANTS } from '@/lib/backtests/config';
import { configKey, type SeriesConfigRow } from '@/lib/backtests/rows';
import { classifyPf, compareByTest, MIN_TRADES } from '@/lib/backtests/stats';
import { fmtPct, noiseTone, ROW_HEADER, TABLE, TABLE_WRAPPER, TD, TD_NUM, TH, TH_NUM } from './format';
import { PfCell } from './PfCell';

export function SeriesConfigTable({ rows, variant }: { rows: SeriesConfigRow[]; variant: string }) {
  const sorted = [...rows].sort((a, b) =>
    compareByTest({ key: configKey(a.config), test: a.test }, { key: configKey(b.config), test: b.test }),
  );
  const enough = rows.filter((r) => r.test !== null && r.test.trades >= MIN_TRADES).length;
  const noTrades = rows.filter((r) => classifyPf(r.test) === 'no-trades').length;

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-base font-semibold">Every {variant} configuration on this series</h2>
      <p className="text-sm text-slate-300">
        {rows.length} configurations shown, {enough} with at least {MIN_TRADES} test trades, {noTrades} with none. The other{' '}
        {VARIANTS.length - 1} exit variants multiply the search.{' '}
        <strong className="text-amber-300">Picking the best row here is choosing on the test window.</strong>
      </p>
      {rows.length > 0 && (
        <div className={TABLE_WRAPPER}>
          <table className={TABLE}>
            <caption className="sr-only">
              {variant} configurations on this series, usable test results first by PF, then noise by trade count
            </caption>
            <thead>
              <tr>
                {['Stop', 'Filter', 'Toggles', 'Filter applied by'].map((label) => (
                  <th key={label} scope="col" className={TH}>
                    {label}
                  </th>
                ))}
                {['Train PF', 'Test PF', 'Test return', 'Test max drawdown', 'Test win rate'].map((label) => (
                  <th key={label} scope="col" className={TH_NUM}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map((row) => {
                const shipped = isShipped(row.config);
                return (
                  <tr key={configKey(row.config)} className={shipped ? 'bg-sky-950/60' : 'hover:bg-slate-900/60'}>
                    <th scope="row" className={ROW_HEADER}>
                      {row.config.stopStrategy}
                      {shipped && (
                        <span className="ml-2 rounded border border-sky-700 px-1 text-[10px] uppercase text-sky-300">
                          shipped
                        </span>
                      )}
                    </th>
                    <td className={TD}>{filterKey(row.config)}</td>
                    <td className={TD}>{row.config.entryToggles}</td>
                    <td className={TD}>{row.filterFidelity}</td>
                    <PfCell stats={row.train} column="train" />
                    <PfCell stats={row.test} column="test" />
                    <td className={`${TD_NUM} ${noiseTone(row.test)}`}>{fmtPct(row.test?.returnPct ?? null)}</td>
                    <td className={`${TD_NUM} ${noiseTone(row.test)}`}>{fmtPct(row.test?.maxDdPct ?? null)}</td>
                    <td className={`${TD_NUM} ${noiseTone(row.test)}`}>{fmtPct(row.test?.winRate ?? null)}</td>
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
