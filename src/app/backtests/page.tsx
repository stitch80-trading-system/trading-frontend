import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { ConfigForm } from '@/components/backtests/ConfigForm';
import { InstrumentTable } from '@/components/backtests/InstrumentTable';
import { Loading } from '@/components/backtests/Loading';
import { PageShell } from '@/components/backtests/PageShell';
import { PooledSummary } from '@/components/backtests/PooledSummary';
import { ReadingRules } from '@/components/backtests/ReadingRules';
import { RunHeader } from '@/components/backtests/RunHeader';
import { SelectionTable } from '@/components/backtests/SelectionTable';
import {
  isShipped,
  parseConfig,
  parseRunId,
  parseScope,
  type RawParams,
  type Scope,
  type StrategyConfig,
} from '@/lib/backtests/config';
import { fetchConfigAcrossSeries, fetchRuns, fetchSelection, type RunSummary } from '@/lib/backtests/queries';
import { rethrowForBoundary } from '@/lib/dbErrors';

export const metadata: Metadata = {
  title: 'Backtests — Trading System',
  description: 'Stored backtest results across instruments, with sample size and concentration shown.',
};

async function Results({ run, config, scope }: { run: RunSummary; config: StrategyConfig; scope: Scope }) {
  const [rows, selection] = await Promise.all([
    fetchConfigAcrossSeries(run, config, scope),
    fetchSelection(run),
  ]).catch(rethrowForBoundary);

  return (
    <>
      {rows.length === 0 ? (
        <p className="rounded border border-amber-800 bg-amber-950/40 px-3 py-2 text-sm text-amber-300">
          No series match these filters, so there is nothing to pool.
        </p>
      ) : (
        <>
          <PooledSummary rows={rows} config={config} scope={scope} />
          <InstrumentTable rows={rows} runId={run.id} />
        </>
      )}
      <SelectionTable rows={selection} runId={run.id} />
      <p className="text-sm text-slate-500">
        Equity curves are not shown: the stored results are aggregates only, and the per-trade exports are gone.
      </p>
    </>
  );
}

export default async function BacktestsPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const params = await searchParams;
  const runId = parseRunId(params.run);
  if (runId === 'invalid') notFound();

  // Resolved before the Suspense boundary, so an unknown run is a real 404.
  const runs = await fetchRuns().catch(rethrowForBoundary);
  const run = runId === null ? runs.at(0) : runs.find((r) => r.id === runId);
  if (!run && runId !== null) notFound();

  const config = parseConfig(params);
  const scope = parseScope(params);

  return (
    <PageShell title="Backtests" subtitle="What a configuration did across instruments, and what selection picked.">
      {!run ? (
        <p className="text-sm text-slate-400">There are no backtest runs in the database.</p>
      ) : (
        <>
          <RunHeader run={run} runs={runs} />
          <ReadingRules />
          <section className="flex flex-col gap-3">
            <h2 className="text-base font-semibold">
              One configuration across instruments{isShipped(config) ? ' (shipped configuration)' : ''}
            </h2>
            <ConfigForm runId={run.id} config={config} scope={scope} />
            <p className="text-sm font-medium text-amber-300">
              Stepping through configurations and keeping the best test figure is choosing on the test window.
            </p>
          </section>
          <Suspense key={JSON.stringify([run.id, config, scope])} fallback={<Loading />}>
            <Results run={run} config={config} scope={scope} />
          </Suspense>
        </>
      )}
    </PageShell>
  );
}
