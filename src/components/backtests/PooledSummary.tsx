import {
  concentrationStatus,
  MAX_SERIES_GROSS_PROFIT_SHARE,
  MIN_TRADES,
  type PooledStats,
} from '@/lib/backtests/stats';
import type { Scope, StrategyConfig } from '@/lib/backtests/config';
import { l0Note, poolWindow, type InstrumentRow } from '@/lib/backtests/rows';
import { ConcentrationBadge } from './ConcentrationBadge';
import { DASH, fmtShare, ROW_HEADER, TABLE, TD_NUM, TH, TH_NUM } from './format';
import { PfValue } from './PfCell';

export function PooledSummary({
  rows,
  config,
  scope,
}: {
  rows: InstrumentRow[];
  config: StrategyConfig;
  scope: Scope;
}) {
  const note = l0Note(config, scope, rows);
  const train = poolWindow(rows, 'train');
  const test = poolWindow(rows, 'test');
  const underlyings = new Set(rows.map((r) => r.underlying)).size;
  const uncosted = rows.filter((r) => !r.costsModelled).length;

  const lines: { label: string; render: (p: PooledStats | null, column: 'train' | 'test') => React.ReactNode }[] = [
    {
      label: 'Pooled profit factor',
      render: (p, column) => (
        <PfValue
          stats={p}
          column={column}
          pooled={p ? { seriesCount: p.seriesCount, status: concentrationStatus(p.topShare, rows.length) } : undefined}
        />
      ),
    },
    { label: 'Trades', render: (p) => p?.trades.toLocaleString('en-US') ?? '0' },
    { label: 'Series with trades', render: (p) => p?.seriesCount ?? 0 },
    { label: 'Top series by gross profit', render: (p) => p?.topSeries ?? DASH },
    { label: 'Its share of gross profit', render: (p) => fmtShare(p?.topShare ?? null) },
    {
      label: 'Profit factor without it',
      render: (p) => {
        if (p === null || p.topSeries === null || p.seriesCount < 2) return DASH;
        return p.exTopProfitFactor === null ? 'no losses' : p.exTopProfitFactor.toFixed(2);
      },
    },
    {
      label: `Concentration (share limit ${MAX_SERIES_GROSS_PROFIT_SHARE.toFixed(2)})`,
      render: (p) => (p === null ? DASH : <ConcentrationBadge status={concentrationStatus(p.topShare, rows.length)} />),
    },
  ];

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-base font-semibold">
        Pooled over {rows.length} series ({underlyings} distinct underlyings)
      </h2>
      <div className="overflow-x-auto rounded border border-slate-800">
        <table className={TABLE}>
          <caption className="sr-only">Pooled train and test figures for the listed series</caption>
          <thead>
            <tr>
              <th scope="col" className={TH}>
                Figure
              </th>
              <th scope="col" className={TH_NUM}>
                Train
              </th>
              <th scope="col" className={TH_NUM}>
                Test (the result)
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.label}>
                <th scope="row" className={ROW_HEADER}>
                  {line.label}
                </th>
                <td className={`${TD_NUM} text-slate-400`}>{line.render(train, 'train')}</td>
                <td className={TD_NUM}>{line.render(test, 'test')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {uncosted > 0 && (
        <p className="text-sm text-amber-300">{uncosted} of these series have no trading costs modelled.</p>
      )}
      {note === 'differs' && (
        <p className="text-sm text-slate-400">
          This pools every series listed below. The L0 row in the selection table pools only those with at least{' '}
          {MIN_TRADES} train trades, so for the shipped configuration the two numbers differ and both are right.
        </p>
      )}
      {note === 'not-comparable' && (
        <p className="text-sm text-slate-400">
          The L0 row in the selection table ignores these filters: it pools the capital-eligible series with at least{' '}
          {MIN_TRADES} train trades, a different set from this pool.
        </p>
      )}
    </section>
  );
}
