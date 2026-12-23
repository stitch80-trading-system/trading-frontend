import { NextRequest, NextResponse } from 'next/server';
import { toApiError } from '@/lib/dbErrors';
import { fetchCandles } from '@/lib/queries';
import { isValidSource, type Source } from '@/lib/sources';

const DEFAULT_LIMIT = 6000;
const MAX_LIMIT = 20000;

/**
 * Parses an optional epoch-seconds query param. Missing/empty -> null
 * (unbounded, the default) — but a value that IS present and doesn't parse
 * (e.g. `from=2024-01-01`) returns undefined so the caller can reject it
 * with a 400 rather than silently treating a typo'd filter as "no filter".
 */
function parseEpochSeconds(value: string | null): number | null | undefined {
  if (value === null || value === '') {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * Parses the optional limit param, defaulting to 6000. A present-but-invalid
 * value (unparseable, negative, or zero) returns undefined so the caller can
 * reject it with a 400. An in-range value is hard-capped at 20000 silently —
 * that clamp is safe to do quietly because the response's `truncated` field
 * now reports its effect (see src/lib/queries.ts).
 */
function parseLimit(value: string | null): number | undefined {
  if (value === null || value === '') {
    return DEFAULT_LIMIT;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return undefined;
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

  const fromRaw = searchParams.get('from');
  const from = parseEpochSeconds(fromRaw);
  if (from === undefined) {
    return NextResponse.json({ error: `Invalid from: ${fromRaw}` }, { status: 400 });
  }

  const toRaw = searchParams.get('to');
  const to = parseEpochSeconds(toRaw);
  if (to === undefined) {
    return NextResponse.json({ error: `Invalid to: ${toRaw}` }, { status: 400 });
  }

  const limitRaw = searchParams.get('limit');
  const limit = parseLimit(limitRaw);
  if (limit === undefined) {
    return NextResponse.json({ error: `Invalid limit: ${limitRaw}` }, { status: 400 });
  }

  try {
    const result = await fetchCandles({ source, symbol, interval, from, to, limit });
    return NextResponse.json(result);
  } catch (err) {
    console.error(err);
    const { status, body } = toApiError(err);
    return NextResponse.json(body, { status });
  }
}
