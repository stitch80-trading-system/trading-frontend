import { NextRequest, NextResponse } from 'next/server';
import { fetchCandles } from '@/lib/queries';
import { isValidSource, type Source } from '@/lib/sources';

const DEFAULT_LIMIT = 6000;
const MAX_LIMIT = 20000;

/** Parses an optional epoch-seconds query param. Missing or malformed -> null (unbounded). */
function parseEpochSeconds(value: string | null): number | null {
  if (value === null || value === '') {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Parses the optional limit param, defaulting to 6000 and hard-capping at 20000. */
function parseLimit(value: string | null): number {
  if (value === null || value === '') {
    return DEFAULT_LIMIT;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_LIMIT;
  }
  return Math.min(Math.trunc(parsed), MAX_LIMIT);
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;

  const sourceParam = searchParams.get('source') ?? 'backtest';
  if (!isValidSource(sourceParam)) {
    return NextResponse.json({ error: `Invalid source: ${sourceParam}` }, { status: 400 });
  }
  const source: Source = sourceParam;

  const symbol = searchParams.get('symbol');
  const interval = searchParams.get('interval');
  if (!symbol || !interval) {
    return NextResponse.json(
      { error: 'symbol and interval are required query parameters' },
      { status: 400 }
    );
  }

  const from = parseEpochSeconds(searchParams.get('from'));
  const to = parseEpochSeconds(searchParams.get('to'));
  const limit = parseLimit(searchParams.get('limit'));

  const result = await fetchCandles({ source, symbol, interval, from, to, limit });
  return NextResponse.json(result);
}
