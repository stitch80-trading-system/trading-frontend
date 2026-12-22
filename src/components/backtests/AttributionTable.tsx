import type { AttributionRow } from '@/lib/backtests/queries';
import { fmtPct, noiseTone, ROW_HEADER, TABLE, TD_NUM, TH, TH_NUM } from './format';
import { PfCell } from './PfCell';

export function AttributionTable({ rows, configLabel }: { rows: AttributionRow[]; configLabel: string }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-base font-semibold">By signal type: {configLabel}</h2>
      <p className="text-sm text-amber-300">
        Full window: includes the training period, so it describes and does not prove.
      </p>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-400">No signal-type results for this configuration.</p>
      ) : (
        <div className="overflow-x-auto rounded border border-slate-800">
          <table className={TABLE}>
            <caption className="sr-only">Full-window results by signal type</caption>
            <thead>
              <tr>
                <th scope="col" className={TH}>
                  Signal type
                </th>
                {['Full-window PF', 'Return', 'Max drawdown', 'Win rate'].map((label) => (
                  <th key={label} scope="col" className={TH_NUM}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.signalType}>
                  <th scope="row" className={ROW_HEADER}>
                    {row.signalType}
                  </th>
                  {/* 'train' styling: in-sample figures are dimmed and never highlighted. */}
                  <PfCell stats={row.stats} column="train" />
                  <td className={`${TD_NUM} ${noiseTone(row.stats)}`}>{fmtPct(row.stats?.returnPct ?? null)}</td>
                  <td className={`${TD_NUM} ${noiseTone(row.stats)}`}>{fmtPct(row.stats?.maxDdPct ?? null)}</td>
                  <td className={`${TD_NUM} ${noiseTone(row.stats)}`}>{fmtPct(row.stats?.winRate ?? null)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
