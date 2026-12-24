import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { AttributionTable } from '@/components/backtests/AttributionTable';
import { BUTTON, FIELD_LABEL, LINK, SELECT } from '@/components/backtests/format';
import { Loading } from '@/components/backtests/Loading';
import { PageShell } from '@/components/backtests/PageShell';
import { ReadingRules } from '@/components/backtests/ReadingRules';
import { SeriesConfigTable } from '@/components/backtests/SeriesConfigTable';
import {
  filterKey,
  isShipped,
  parseConfig,
  parseRunId,
  SHIPPED_CONFIG,
  VARIANTS,
  type RawParams,
} from '@/lib/backtests/config';
import { fetchAttribution, fetchRuns, fetchSeriesConfigs, fetchSeriesInfo } from '@/lib/backtests/queries';
import { chartHref, decodeSegment } from '@/lib/backtests/rows';
import { rethrowForBoundary } from '@/lib/dbErrors';

export const metadata: Metadata = {
  title: 'Series backtests — Trading System',
  description: 'Every stored configuration for one series, train beside test.',
};

async function Results({
  runId,
  symbol,
  interval,
  variant,
}: {
  runId: number;
  symbol: string;
  interval: string;
  variant: string;
}) {
  const config = { ...SHIPPED_CONFIG, variant };
  const [configs, attribution] = await Promise.all([
    fetchSeriesConfigs(runId, symbol, interval, variant),
    fetchAttribution(runId, symbol, interval, config),
  ]).catch(rethrowForBoundary);

  return (
    <>
      <SeriesConfigTable rows={configs} variant={variant} />
      <AttributionTable
        rows={attribution}
        configLabel={
          isShipped(config)
            ? `shipped configuration (${config.variant}, ${config.stopStrategy}, ${filterKey(config)}, ${config.entryToggles})`
            : `${config.variant} exits with the shipped stop, filter and entry settings`
        }
      />
    </>
  );
}

export default async function SeriesBacktestsPage({
  params,
  searchParams,
}: {
  params: Promise<{ symbol: string; interval: string }>;
  searchParams: Promise<RawParams>;
}) {
  const [segments, query] = await Promise.all([params, searchParams]);
  const symbol = decodeSegment(segments.symbol);
  const interval = decodeSegment(segments.interval);
  const runId = parseRunId(query.run);
  if (symbol === null || interval === null || runId === 'invalid') notFound();

  // Both lookups finish before the Suspense boundary, so an unknown run or series is a real 404.
  const runs = await fetchRuns().catch(rethrowForBoundary);
  const run = runId === null ? runs.at(0) : runs.find((r) => r.id === runId);
  if (!run) notFound();
  const series = await fetchSeriesInfo(run, symbol, interval).catch(rethrowForBoundary);
  if (!series) notFound();

  const { variant } = parseConfig(query);
  const facts = [
    series.displayName,
    series.venue,
    series.clusterId,
    `tier ${series.tier}`,
    series.capitalEligible ? 'capital-eligible' : 'not capital-eligible',
    series.costsModelled ? 'trading costs modelled' : 'no trading costs modelled',
    `run ${run.runUid}`,
    `split ${run.splitDate ?? 'not recorded'}`,
  ];

  return (
    <PageShell title={`${series.symbol} ${series.interval}`} subtitle={facts.join(' · ')}>
      <div className="flex flex-wrap items-end gap-6">
        <Link className={`${LINK} py-1.5 text-sm`} href={`/backtests?run=${run.id}`}>
          Back to all backtests
        </Link>
        <Link className={`${LINK} py-1.5 text-sm`} href={chartHref(series.symbol, series.interval)}>
          Open chart
        </Link>
        <form method="get" className="flex items-end gap-2" key={variant}>
          <input type="hidden" name="run" value={run.id} />
          <label className="flex flex-col gap-1">
            <span className={FIELD_LABEL}>Exit variant</span>
            <select name="variant" defaultValue={variant} className={SELECT}>
              {VARIANTS.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className={BUTTON}>
            Apply
          </button>
        </form>
      </div>
      <ReadingRules />
      <Suspense key={`${run.id} ${series.symbol} ${series.interval} ${variant}`} fallback={<Loading />}>
        <Results runId={run.id} symbol={series.symbol} interval={series.interval} variant={variant} />
      </Suspense>
    </PageShell>
  );
}
