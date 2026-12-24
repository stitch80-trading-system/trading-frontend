import { NextResponse } from 'next/server';
import { toApiError } from '@/lib/dbErrors';
import { fetchSeriesSummary } from '@/lib/queries';

export async function GET() {
  try {
    const series = await fetchSeriesSummary();
    return NextResponse.json({ series });
  } catch (err) {
    console.error(err);
    const { status, body } = toApiError(err);
    return NextResponse.json(body, { status });
  }
}
