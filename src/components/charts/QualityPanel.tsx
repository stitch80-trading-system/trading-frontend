'use client';

import type { IChartApi, UTCTimestamp } from 'lightweight-charts';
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
 * phase: with up to ~5,869 bars in a series, a hole is otherwise impossible
 * to spot by eye. No weekday/calendar special-casing — these are 24/7 venue
 * feeds (crypto and HIP-3 perps both trade weekends), so every gap listed
 * here is a genuine one, same as `detectGaps` already decided.
 *
 * "Clean" is deliberately strict. Truncation, an unrecognised interval (gap
 * detection never ran) and mid-series indicator holes are all just as much
 * a reason to distrust this view as an actual gap — an operator spot-checking
 * a backfilled instrument must never see a green "clean" banner over a series
 * that was only partially inspected. Each of these gets the same warning
 * treatment as a gap: a bold line in the same list, not a quiet footnote.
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
  const missingBars = quality.gaps.reduce((sum, gap) => sum + gap.missingBars, 0);
  const flatCount = quality.flatBars.length;
  const gapCheckUnavailable = quality.gapCheck === 'unsupported-interval';
  const indicatorHoles = quality.indicatorHoles;

  const clean =
    gapCount === 0 && flatCount === 0 && !gapCheckUnavailable && !truncated && indicatorHoles.length === 0;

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
        <span className="font-semibold">{clean ? 'Data quality: clean' : 'Data quality: issues found'}</span>
        <span>
          {gapCount} gap{gapCount === 1 ? '' : 's'}
        </span>
        <span>
          {missingBars} missing bar{missingBars === 1 ? '' : 's'}
        </span>
        <span>
          {flatCount} flat bar{flatCount === 1 ? '' : 's'}
        </span>
      </div>

      {hasWarningLines && (
        <ul className="mt-2 flex flex-col gap-1 border-t border-white/10 pt-2">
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
          {quality.gaps.map((gap) => (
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
