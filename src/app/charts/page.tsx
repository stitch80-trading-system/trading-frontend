import type { Metadata } from 'next';
import { ChartsExplorer } from '@/components/charts/ChartsExplorer';

export const metadata: Metadata = {
  title: 'Chart Viewer — Trading System',
  description: 'Candlestick charts with EMA ribbon, ADX and data-quality gap detection.',
};

export default function ChartsPage() {
  return <ChartsExplorer />;
}
