import type { Candle, Gap, Quality } from './types';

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

/**
 * Classifies one gap as an expected weekend absence or a genuine ('other')
 * one. Only meaningful for proxy (Yahoo daily) series, which have no
 * Saturday/Sunday bars by construction — the caller (fetchCandles in
 * queries.ts) decides whether to invoke this at all, gated on data_source
 * === 'proxy'; venue data is 24/7 (see detectGaps above) and must never run
 * through here. This function itself stays provenance-blind on purpose —
 * it only answers "could every missing bar in this gap be explained by the
 * weekend", nothing more.
 *
 * Strict by design, because misclassifying a real gap as 'weekend' is the
 * failure mode that matters (the reverse is merely noisy): a gap counts as
 * 'weekend' only if EVERY missing bar timestamp — enumerated from
 * `gap.afterTime + stepSeconds` up to (excluding) `gap.beforeTime` — falls
 * on a Saturday or Sunday in UTC. A holiday that extends a weekend (e.g.
 * Friday+Saturday+Sunday, or Saturday+Sunday+Monday) is 'other'. A gap with
 * missingBars === 0 (detectGaps' out-of-cadence case) has no missing
 * timestamps to check at all and is always 'other'.
 */
export function classifyGap(gap: Gap, stepSeconds: number): 'weekend' | 'other' {
  if (gap.missingBars === 0) {
    return 'other';
  }

  for (let time = gap.afterTime + stepSeconds; time < gap.beforeTime; time += stepSeconds) {
    const dayOfWeek = new Date(time * 1000).getUTCDay(); // 0 = Sunday, 6 = Saturday
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      return 'other';
    }
  }

  return 'weekend';
}

/** Returns the times of candles whose high equals low (zero trading range). */
export function findFlatBars(candles: Candle[]): number[] {
  return candles.filter((candle) => candle.high === candle.low).map((candle) => candle.time);
}

export type QualityState = 'clean' | 'clean-apart-from-weekends' | 'issues';

/**
 * Applies the "clean" rule to one fetched series' quality info, deciding
 * between QualityPanel's three headline states. Only 'other' gaps (see
 * classifyGap above) count against clean — an expected weekend absence on a
 * proxy series does not — but the bare word "clean" must still never cover
 * a series with ANY unexplained absence: a proxy series with weekend gaps
 * and nothing else wrong gets 'clean-apart-from-weekends', never 'clean'.
 * For a venue/unknown/mixed series every gap is already tagged 'other' (see
 * queries.ts, which never runs classifyGap for them), so this collapses to
 * "any gap counts against clean" there, same as before this feature existed.
 *
 * `truncated` is passed separately because it lives on CandlesResponse, not
 * on Quality itself. Deliberately a pure function, importable straight into
 * gaps.test.ts, since QualityPanel.tsx (its only caller) has no component-
 * level test harness in this repo to exercise it through rendering.
 */
export function resolveQualityState(quality: Quality, truncated: boolean): QualityState {
  const otherGapCount = quality.gaps.filter((gap) => gap.kind !== 'weekend').length;
  const weekendGapCount = quality.gaps.length - otherGapCount;
  const baseClean =
    otherGapCount === 0 &&
    quality.flatBars.length === 0 &&
    quality.gapCheck !== 'unsupported-interval' &&
    !truncated &&
    quality.indicatorHoles.length === 0;

  if (!baseClean) {
    return 'issues';
  }
  return weekendGapCount === 0 ? 'clean' : 'clean-apart-from-weekends';
}
