import type { Metadata } from 'next';
import { ChartsExplorer } from '@/components/charts/ChartsExplorer';
import { DEFAULT_INTERVAL, DEFAULT_SYMBOL } from '@/components/charts/utils';
import { firstParam } from '@/lib/params';

export const metadata: Metadata = {
  title: 'Chart Viewer — Trading System',
  description: 'Candlestick charts with EMA ribbon, ADX and data-quality gap detection.',
};

export default async function ChartsPage({ searchParams }: PageProps<'/charts'>) {
  const params = await searchParams;
  const requested = { symbol: firstParam(params.symbol), interval: firstParam(params.interval) };
  // Not validated here: a pair the registry doesn't list falls through
  // resolveSelection once the series list loads.
  const initialSelection = {
    symbol: requested.symbol ?? DEFAULT_SYMBOL,
    interval: requested.interval ?? DEFAULT_INTERVAL,
  };

  // Keyed so that following a link with other params starts over from them.
  return (
    <ChartsExplorer
      key={JSON.stringify(requested)}
      initialSelection={initialSelection}
      requested={requested}
    />
  );
}
