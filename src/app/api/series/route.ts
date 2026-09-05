import { NextRequest, NextResponse } from 'next/server';
import { fetchSeriesSummary } from '@/lib/queries';
import { isValidSource, type Source } from '@/lib/sources';

export async function GET(request: NextRequest) {
  const sourceParam = request.nextUrl.searchParams.get('source') ?? 'backtest';

  if (!isValidSource(sourceParam)) {
    return NextResponse.json({ error: `Invalid source: ${sourceParam}` }, { status: 400 });
  }
  const source: Source = sourceParam;

  const series = await fetchSeriesSummary(source);
  return NextResponse.json({ series });
}
