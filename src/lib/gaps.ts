import type { Candle, Gap } from './types';

/**
 * Finds deviations from the expected bar spacing in an ascending series of
 * epoch-second timestamps.
 *
 * Venue data here is 24/7 for both crypto and HIP-3 perps, so there is no
 * such thing as an "expected" weekend gap — a missing bar is a genuine data
 * gap on any day of the week. Do NOT add weekday/calendar special-casing.
 *
 * A delta smaller than stepSeconds is also a deviation (e.g. a duplicate-ish
 * or out-of-cadence bar) and is reported with missingBars: 0 rather than
 * silently skipped.
 */
export function detectGaps(times: number[], stepSeconds: number): Gap[] {
  if (times.length < 2) {
    return [];
  }

  const gaps: Gap[] = [];
  for (let i = 1; i < times.length; i++) {
    const afterTime = times[i - 1];
    const beforeTime = times[i];
    const delta = beforeTime - afterTime;

    if (delta === stepSeconds) {
      continue;
    }

    const missingBars = delta < stepSeconds ? 0 : Math.round(delta / stepSeconds) - 1;
    gaps.push({ afterTime, beforeTime, missingBars });
  }

  return gaps;
}

/** Returns the times of candles whose high equals low (zero trading range). */
export function findFlatBars(candles: Candle[]): number[] {
  return candles.filter((candle) => candle.high === candle.low).map((candle) => candle.time);
}
