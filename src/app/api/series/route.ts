import { NextResponse } from 'next/server';
import { fetchSeriesSummary } from '@/lib/queries';

export async function GET() {
  const series = await fetchSeriesSummary();
  return NextResponse.json({ series });
}
