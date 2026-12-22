import type { Metadata } from 'next';
import { ChartsExplorer } from '@/components/charts/ChartsExplorer';
import { DEFAULT_INTERVAL, DEFAULT_SYMBOL } from '@/components/charts/utils';

export const metadata: Metadata = {
  title: 'Chart Viewer — Trading System',
  description: 'Candlestick charts with EMA ribbon, ADX and data-quality gap detection.',
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ChartsPage({ searchParams }: PageProps<'/charts'>) {
  const params = await searchParams;
  // Not validated here: a pair the registry doesn't list falls through
  // resolveSelection once the series list loads.
  const initialSelection = {
    symbol: first(params.symbol) ?? DEFAULT_SYMBOL,
    interval: first(params.interval) ?? DEFAULT_INTERVAL,
  };

  return <ChartsExplorer initialSelection={initialSelection} />;
}
