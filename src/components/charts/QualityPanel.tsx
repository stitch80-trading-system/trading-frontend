'use client';

import type { IChartApi, UTCTimestamp } from 'lightweight-charts';
import { resolveQualityState } from '@/lib/gaps';
import type { Quality } from '@/lib/types';
import { formatUtc } from './utils';

interface QualityPanelProps {
  quality: Quality;
  interval: string;
  barCount: number;
  totalBars: number;
  truncated: boolean;
  chartApiRef: React.RefObject<IChartApi | null>;
  userControlledRangeRef: React.RefObject<boolean>;
}

/**
 * Data-quality banner + clickable gap list. This is the point of the whole
 * viewer: with thousands of bars in a series, a hole is otherwise impossible
 * to spot by eye. No weekday/calendar special-casing happens in this
 * component — by the time `quality.gaps` gets here every gap already
 * carries a `kind` decided upstream (fetchCandles in queries.ts, gated on
 * data_source === 'proxy'): a venue/unknown/mixed series never has a
 * 'weekend'-kind gap at all, so this component reacts to `kind`, it doesn't
 * need to know the series' provenance itself.
 *
 * "Clean" is deliberately strict. Truncation, an unrecognised interval (gap
 * detection never ran) and mid-series indicator holes are all just as much
 * a reason to distrust this view as an actual gap — an operator spot-checking
 * a backfilled instrument must never see a green "clean" banner over a series
 * that was only partially inspected. Each of these gets the same warning
 * treatment as a gap: a bold line in the same list, not a quiet footnote.
 *
 * Weekend gaps on a proxy series are the one deliberate exception: a
 * genuinely gap-free proxy series still has hundreds of them (Yahoo daily
 * has no Saturday/Sunday bars), so counting them against "clean" would keep
 * the banner permanently amber for every proxy series and bury the signal.
 * But the word "clean" must never appear unqualified over a series with ANY
 * unexplained absence, so a proxy series with weekend gaps and nothing else
 * wrong gets a third, distinct headline ("clean apart from N weekend
 * gaps") — never the bare "clean" text, and never styled or worded the same
 * as a real "issues found".
 */
export function QualityPanel({
  quality,
  interval,
  barCount,
  totalBars,
  truncated,
  chartApiRef,
  userControlledRangeRef,
}: QualityPanelProps) {
  const gapCount = quality.gaps.length;
  // `!== 'weekend'` rather than `=== 'other'` so a gap that somehow reaches
  // here unclassified (kind undefined) defaults to the conservative bucket
  // — counted against clean and listed individually — instead of silently
  // vanishing from both. In practice every gap in an API response is fully
  // classified (see queries.ts) so this only matters as a safety net.
  const otherGaps = quality.gaps.filter((gap) => gap.kind !== 'weekend');
  const weekendGaps = quality.gaps.filter((gap) => gap.kind === 'weekend');
  const otherGapCount = otherGaps.length;
  const weekendGapCount = weekendGaps.length;
  const missingBars = quality.gaps.reduce((sum, gap) => sum + gap.missingBars, 0);
  const weekendMissingBars = weekendGaps.reduce((sum, gap) => sum + gap.missingBars, 0);
  const flatCount = quality.flatBars.length;
  const gapCheckUnavailable = quality.gapCheck === 'unsupported-interval';
  const indicatorHoles = quality.indicatorHoles;

  // The three-state "clean" decision is a pure function in lib/gaps.ts —
  // see resolveQualityState's doc — so it stays unit-testable without a
  // component-rendering harness (this repo doesn't have one).
  const qualityState = resolveQualityState(quality, truncated);
  const clean = qualityState === 'clean';
  const cleanApartFromWeekends = qualityState === 'clean-apart-from-weekends';

  const headline = clean
    ? 'Data quality: clean'
    : cleanApartFromWeekends
      ? `Data quality: clean apart from ${weekendGapCount} weekend gap${weekendGapCount === 1 ? '' : 's'}`
      : 'Data quality: issues found';

  const hasWarningLines = truncated || gapCheckUnavailable || indicatorHoles.length > 0 || gapCount > 0;

  function jumpToGap(afterTime: number, beforeTime: number) {
    const chart = chartApiRef.current;
    if (!chart) return;
    // Jumping to a gap counts as the user taking control of the time
    // scale — a later resize must not throw them back to the full range
    // (see userControlledRangeRef, owned by ChartsExplorer).
    userControlledRangeRef.current = true;
    // Pad the visible range on both sides so the gap doesn't land flush
    // against the chart edge.
    const pad = Math.max(beforeTime - afterTime, 1);
    chart.timeScale().setVisibleRange({
      from: (afterTime - pad) as UTCTimestamp,
      to: (beforeTime + pad) as UTCTimestamp,
    });
  }

  return (
    <div
      className={`shrink-0 rounded border px-4 py-2 text-sm ${
        clean
          ? 'border-emerald-900 bg-emerald-950/30 text-emerald-300'
          : 'border-amber-800 bg-amber-950/30 text-amber-200'
      }`}
    >
      <div className="flex flex-wrap items-center gap-4">
        <span className="font-semibold">{headline}</span>
        <span>
          {gapCount} gap{gapCount === 1 ? '' : 's'}
          {weekendGapCount > 0 && ` (${weekendGapCount} weekend · ${otherGapCount} other)`}
        </span>
        <span>
          {missingBars} missing bar{missingBars === 1 ? '' : 's'}
        </span>
        <span>
          {flatCount} flat bar{flatCount === 1 ? '' : 's'}
        </span>
      </div>

      {/* The detail list is bounded and scrollable. A proxy series can list 100+ holiday
          gaps, and unbounded it grew this panel to 2,715px inside a 720px viewport — the
          page itself does not scroll, so the chart was rendered but unreachable, exactly
          for the series that most need looking at. The counts above are never clipped;
          only this detail list scrolls. */}
      {hasWarningLines && (
        <ul className="mt-2 flex max-h-48 flex-col gap-1 overflow-y-auto border-t border-white/10 pt-2">
          {truncated && (
            <li className="font-semibold text-amber-200">
              Showing newest {barCount.toLocaleString()} of {totalBars.toLocaleString()} bars — gap analysis
              covers only this window
            </li>
          )}
          {gapCheckUnavailable && (
            <li className="font-semibold text-amber-200">
              Gap detection unavailable: unrecognised interval &quot;{interval}&quot;
            </li>
          )}
          {indicatorHoles.length > 0 && (
            <li className="font-semibold text-amber-200">
              Indicator holes: {indicatorHoles.map((hole) => `${hole.name} (${hole.count})`).join(', ')}
            </li>
          )}
          {weekendGapCount > 0 && (
            <li className="text-amber-300/80">
              {weekendGapCount} weekend gap{weekendGapCount === 1 ? '' : 's'} ({weekendMissingBars} missing bar
              {weekendMissingBars === 1 ? '' : 's'}) — not shown individually, expected for proxy data
            </li>
          )}
          {otherGaps.map((gap) => (
            <li key={`${gap.afterTime}-${gap.beforeTime}`}>
              <button
                type="button"
                onClick={() => jumpToGap(gap.afterTime, gap.beforeTime)}
                className="text-left text-amber-300 underline decoration-dotted underline-offset-2 hover:text-amber-100"
              >
                gap: {gap.missingBars} bar{gap.missingBars === 1 ? '' : 's'} missing — {formatUtc(gap.afterTime)}{' '}
                → {formatUtc(gap.beforeTime)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
