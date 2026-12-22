import Link from 'next/link';
import { compareByTest } from '@/lib/backtests/stats';
import { poolWindow, seriesHref, seriesKey, type InstrumentRow } from '@/lib/backtests/rows';
import { fmtPct, fmtShare, LINK, noiseTone, ROW_HEADER, TABLE, TABLE_WRAPPER, TD, TD_NUM, TH, TH_NUM } from './format';
import { PfCell } from './PfCell';

export function InstrumentTable({ rows, runId }: { rows: InstrumentRow[]; runId: number }) {
  const testGrossProfit = poolWindow(rows, 'test')?.grossProfit ?? 0;
  const sorted = [...rows].sort((a, b) =>
    compareByTest(
      { key: seriesKey(a.symbol, a.interval), test: a.test },
      { key: seriesKey(b.symbol, b.interval), test: b.test },
    ),
  );

  return (
    <div className={TABLE_WRAPPER}>
      <table className={TABLE}>
        <caption className="sr-only">One configuration on each series, usable test results first by PF, then noise by trade count</caption>
        <thead>
          <tr>
            {['Series', 'Venue', 'Cluster', 'Tier'].map((label) => (
              <th key={label} scope="col" className={TH}>
                {label}
              </th>
            ))}
            {['Train PF', 'Test PF', 'Test return', 'Test max drawdown', 'Share of test gross profit'].map((label) => (
              <th key={label} scope="col" className={TH_NUM}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={seriesKey(row.symbol, row.interval)} className="hover:bg-slate-900/60">
              <th scope="row" className={ROW_HEADER}>
                <Link className={LINK} href={seriesHref(row.symbol, row.interval, runId)}>
                  {row.symbol} {row.interval}
                </Link>
                {!row.costsModelled && <span className="ml-2 text-xs text-amber-300">no costs</span>}
              </th>
              <td className={TD}>{row.venue}</td>
              <td className={TD}>{row.clusterId}</td>
              <td className={TD}>{row.tier}</td>
              <PfCell stats={row.train} column="train" />
              <PfCell stats={row.test} column="test" />
              <td className={`${TD_NUM} ${noiseTone(row.test)}`}>{fmtPct(row.test?.returnPct ?? null)}</td>
              <td className={`${TD_NUM} ${noiseTone(row.test)}`}>{fmtPct(row.test?.maxDdPct ?? null)}</td>
              <td className={`${TD_NUM} ${noiseTone(row.test)}`}>
                {fmtShare(row.test && testGrossProfit > 0 ? row.test.grossProfit / testGrossProfit : null)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
