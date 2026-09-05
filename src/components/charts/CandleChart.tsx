'use client';

import { useEffect, useRef, useState } from 'react';
import {
  createChart,
  createSeriesMarkers,
  CandlestickSeries,
  LineSeries,
  ColorType,
  CrosshairMode,
  LineStyle,
  type IChartApi,
  type LineData,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
  type WhitespaceData,
} from 'lightweight-charts';
import type { Candle, CandlesResponse, IndicatorPoint, Signal } from '@/lib/types';

interface CandleChartProps {
  data: CandlesResponse;
  chartApiRef: React.RefObject<IChartApi | null>;
  userControlledRangeRef: React.RefObject<boolean>;
}

const BUY_COLOR = '#26a69a';
const SELL_COLOR = '#ef5350';
// EMA(34) ribbon: green High / blue Close / red Low, so each bound is
// identifiable on its own rather than reading as one undifferentiated band.
// Deliberately lighter than the candle body colors (#26a69a / #ef5350) so the
// High and Low lines stay legible where they cross the candles.
const RIBBON_HIGH_COLOR = '#4ade80';
const RIBBON_CLOSE_COLOR = '#60a5fa';
const RIBBON_LOW_COLOR = '#f87171';
// EMA(8) / EMA(21): two colors visually distinct from the ribbon and from
// each other.
const EMA8_COLOR = '#f472b6';
const EMA21_COLOR = '#facc15';
const ADX_COLOR = '#c084fc';
// Gap markers must read as clearly different from BUY/SELL signal markers.
const GAP_MARKER_COLOR = '#f97316';
// Floor for the computed "fit whole series" bar spacing below — guards only
// against a zero-width container mid-layout, see the comment at its use.
const MIN_FIT_BAR_SPACING = 0.01;

// A mid-series hole (see toIndicatorPoints in src/lib/queries.ts) arrives as
// a point with no `value`. Passed straight through as a WhitespaceData
// point rather than defaulted to a number, so v5's LineSeries renders a
// visible break instead of interpolating a straight line across the hole.
function toLinePoint(point: IndicatorPoint): LineData | WhitespaceData {
  return point.value === undefined
    ? { time: point.time as UTCTimestamp }
    : { time: point.time as UTCTimestamp, value: point.value };
}

// Fixed 2-decimal formatting for the OHLC overlay: these series range from
// ~$100 (SOLUSDT) to ~$120,000 (BTCUSDT), and toLocaleString's thousands
// separators keep the large end readable without truncating it.
function formatPrice(value: number): string {
  return value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * The chart, pane 0 (candles + EMA ribbon + EMA8/21 + signal/gap markers)
 * and, when available, pane 1 (ADX). Rebuilt from scratch whenever `data`
 * changes rather than patched in place: a symbol/interval switch is a whole
 * new dataset with a different hasAdx, and a full rebuild is the only way to
 * guarantee pane 1 exists exactly when it should (see the "ADX not
 * computed" panel below for when it doesn't) — no stale pane left over from
 * the previous instrument.
 */
export function CandleChart({ data, chartApiRef, userControlledRangeRef }: CandleChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  // Detail for the bar currently under the crosshair, when it carries a
  // signal. Drives the small overlay below — hover replaces the removed
  // per-marker text (see signalMarkers below) as the way to read a signal's
  // type and stop-loss without smearing text across the whole plot area.
  const [hoveredSignal, setHoveredSignal] = useState<Signal | null>(null);
  // OHLCV for the bar currently under the crosshair, driving the top-left
  // readout below. Falls back to the last loaded candle (set below, and
  // restored whenever the crosshair leaves the chart) so the row is never
  // empty even before the pointer has moved.
  const [hoveredCandle, setHoveredCandle] = useState<Candle | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // lightweight-charts' own "fit on first data" default only holds up to
    // a few hundred bars: past that it silently falls back to a fixed
    // ~6px-per-bar default spacing and shows just the most recent bars
    // (confirmed against this exact dataset — 5,869 bars renders as the
    // last ~225 regardless of container width, and neither fitContent()
    // nor a post-construction applyOptions({barSpacing}) call talks it out
    // of that once data is loaded). The only reliable way to make every
    // loaded bar fit is to hand the time scale a small-enough barSpacing
    // up front, in the createChart() call itself, before any data exists.
    // The 0.85 factor leaves ~15% of headroom so a modest width change
    // after mount (a viewport a bit narrower than this one, layout still
    // settling) still shows the full range instead of clipping it.
    // A zero-width container (layout not yet settled at mount) would
    // otherwise compute a barSpacing of exactly 0 here — clamp to a small
    // positive floor so the chart never receives that degenerate value.
    // MIN_FIT_BAR_SPACING is far below anything this formula would produce
    // for an actually-laid-out container, even at the API's 20,000-bar
    // limit, so it never constrains a genuine large-series fit.
    const candleCount = Math.max(data.candles.length, 1);
    const fitBarSpacing = Math.max((container.clientWidth / candleCount) * 0.85, MIN_FIT_BAR_SPACING);

    const chart = createChart(container, {
      layout: {
        background: { type: ColorType.Solid, color: '#0a0e14' },
        textColor: '#94a3b8',
        panes: { separatorColor: '#1f2937' },
      },
      grid: {
        vertLines: { color: '#141a24' },
        horzLines: { color: '#141a24' },
      },
      rightPriceScale: { borderColor: '#1f2937' },
      // Default is CrosshairMode.Magnet, which snaps the horizontal line to
      // the nearest series value (here, whichever EMA line is closest) —
      // reads as the crosshair being pinned and not tracking the pointer.
      // Normal makes it follow the mouse freely on both axes.
      crosshair: { mode: CrosshairMode.Normal },
      timeScale: {
        borderColor: '#1f2937',
        timeVisible: true,
        secondsVisible: false,
        barSpacing: fitBarSpacing,
        minBarSpacing: fitBarSpacing / 2,
      },
      autoSize: true,
    });
    chartApiRef.current = chart;

    const candleSeries = chart.addSeries(
      CandlestickSeries,
      {
        upColor: BUY_COLOR,
        downColor: SELL_COLOR,
        borderVisible: false,
        wickUpColor: BUY_COLOR,
        wickDownColor: SELL_COLOR,
      },
      0
    );
    candleSeries.setData(
      data.candles.map((candle) => ({
        time: candle.time as UTCTimestamp,
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
      }))
    );

    chart
      .addSeries(LineSeries, { color: RIBBON_HIGH_COLOR, lineWidth: 2, title: 'EMA34 High', priceLineVisible: false }, 0)
      .setData(data.indicators.ema34High.map(toLinePoint));
    chart
      .addSeries(LineSeries, { color: RIBBON_CLOSE_COLOR, lineWidth: 2, title: 'EMA34 Close', priceLineVisible: false }, 0)
      .setData(data.indicators.ema34Close.map(toLinePoint));
    chart
      .addSeries(LineSeries, { color: RIBBON_LOW_COLOR, lineWidth: 2, title: 'EMA34 Low', priceLineVisible: false }, 0)
      .setData(data.indicators.ema34Low.map(toLinePoint));

    chart
      .addSeries(LineSeries, { color: EMA8_COLOR, lineWidth: 1, title: 'EMA8', priceLineVisible: false }, 0)
      .setData(data.indicators.ema8.map(toLinePoint));
    chart
      .addSeries(LineSeries, { color: EMA21_COLOR, lineWidth: 1, title: 'EMA21', priceLineVisible: false }, 0)
      .setData(data.indicators.ema21.map(toLinePoint));

    // Signal markers: BUY below the bar (green, up arrow), SELL above (red,
    // down arrow). The engine only ever emits BUY/SELL — no exit signals.
    // No `text`: with 100+ signals on a typical series, per-marker labels
    // overlap into an unreadable smear. Shape + color already carry
    // direction; signalType and the stop-loss fields are surfaced on hover
    // instead (see the crosshair subscription and signalsByTime below).
    const signalMarkers: SeriesMarker<Time>[] = data.signals.map((signal) => ({
      time: signal.time as UTCTimestamp,
      position: signal.signal === 'BUY' ? 'belowBar' : 'aboveBar',
      color: signal.signal === 'BUY' ? BUY_COLOR : SELL_COLOR,
      shape: signal.signal === 'BUY' ? 'arrowUp' : 'arrowDown',
    }));

    // Gap markers: a distinct shape and color from either signal marker,
    // placed at the first bar after the hole (beforeTime). No weekday or
    // calendar special-casing — every gap detectGaps found is real.
    const gapMarkers: SeriesMarker<Time>[] = data.quality.gaps.map((gap) => ({
      time: gap.beforeTime as UTCTimestamp,
      position: 'aboveBar',
      color: GAP_MARKER_COLOR,
      shape: 'square',
      text: `gap: ${gap.missingBars} bar${gap.missingBars === 1 ? '' : 's'} missing`,
    }));

    const markers = [...signalMarkers, ...gapMarkers].sort((a, b) => (a.time as number) - (b.time as number));
    createSeriesMarkers(candleSeries, markers);

    if (data.hasAdx) {
      const adxSeries = chart.addSeries(LineSeries, { color: ADX_COLOR, lineWidth: 2, title: 'ADX' }, 1);
      adxSeries.setData(data.indicators.adx.map(toLinePoint));
      adxSeries.createPriceLine({
        price: 25,
        color: '#64748b',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        title: '25',
        axisLabelVisible: true,
      });
      adxSeries.createPriceLine({
        price: 20,
        color: '#64748b',
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        title: '20',
        axisLabelVisible: true,
      });
      chart.panes()[1]?.setHeight(120);
    }

    // Fit the whole loaded range on load — this is the whole point of the
    // tool (Phase 5 spots gaps by eye across the full series, not just the
    // last page of it). The barSpacing set above does the actual work for
    // large series; fitContent() is still called so small series (which
    // fit comfortably at the default spacing) snap to an exact fit rather
    // than sitting at whatever fitBarSpacing rounded to.
    const timeScale = chart.timeScale();
    timeScale.fitContent();
    // Re-fit on resize only until the user takes control of the time
    // scale, then never again for this data load. Size changes fire on
    // window/pane resize, on a price-axis label width change as the
    // visible range autoscales (e.g. a price crossing a 6-digit /
    // 5-digit boundary), and when the ADX pane appears or disappears —
    // and autoSize's ResizeObserver can also correct the chart's pixel
    // size asynchronously after this effect's synchronous setup already
    // ran. An untouched chart should still snap to fit through all of
    // that. But once the user has zoomed or panned (the gesture
    // listeners below) or jumped to a gap (QualityPanel.jumpToGap),
    // userControlledRangeRef flips to true and this stops overriding
    // their view — see ChartsExplorer, which owns the ref and resets it
    // to false only when a new candles payload replaces this one.
    timeScale.subscribeSizeChange(() => {
      if (!userControlledRangeRef.current) {
        timeScale.fitContent();
      }
    });
    // Gestures that count as the user taking control of the time scale —
    // after any of these, the size-change handler above stops re-fitting
    // for the rest of this data load.
    const markUserControlled = () => {
      userControlledRangeRef.current = true;
    };
    container.addEventListener('wheel', markUserControlled, { passive: true });
    container.addEventListener('mousedown', markUserControlled, { passive: true });
    container.addEventListener('touchstart', markUserControlled, { passive: true });

    // Hover detail: look up the signal (if any) and the OHLCV for the bar
    // under the crosshair and surface both in the overlay rendered below —
    // the signal chip replacing the per-marker text removed above, and the
    // OHLC readout giving a TradingView-style readout of the hovered bar.
    const signalsByTime = new Map<number, Signal>();
    for (const signal of data.signals) {
      signalsByTime.set(signal.time, signal);
    }
    const candlesByTime = new Map<number, Candle>();
    for (const candle of data.candles) {
      candlesByTime.set(candle.time, candle);
    }
    // Off-chart (no crosshair bar) falls back to the last loaded candle, so
    // the OHLC row is never empty — both on mount, before the pointer has
    // moved, and whenever the pointer leaves the plot area.
    const lastCandle = data.candles.length > 0 ? data.candles[data.candles.length - 1] : null;
    setHoveredCandle(lastCandle);
    chart.subscribeCrosshairMove((param) => {
      const time = param.time as UTCTimestamp | undefined;
      setHoveredSignal(time !== undefined ? (signalsByTime.get(time) ?? null) : null);
      setHoveredCandle(time !== undefined ? (candlesByTime.get(time) ?? lastCandle) : lastCandle);
    });

    // Cleanup runs on every dep change (new data) and on unmount. React 18
    // StrictMode double-invokes this effect once in dev — since everything
    // above is synchronous (no awaited gap between createChart and this
    // return), that just creates-and-immediately-tears-down one throwaway
    // chart before the real one, which is harmless.
    return () => {
      container.removeEventListener('wheel', markUserControlled);
      container.removeEventListener('mousedown', markUserControlled);
      container.removeEventListener('touchstart', markUserControlled);
      chart.remove();
      if (chartApiRef.current === chart) {
        chartApiRef.current = null;
      }
      setHoveredSignal(null);
      setHoveredCandle(null);
    };
  }, [data, chartApiRef, userControlledRangeRef]);

  // Up/down color for the OHLC readout below, reusing the same two hex
  // values the EMA34 ribbon already uses for its High/Low bounds rather
  // than introducing a second pair of green/red constants.
  const ohlcColor = hoveredCandle && hoveredCandle.close >= hoveredCandle.open ? RIBBON_HIGH_COLOR : RIBBON_LOW_COLOR;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="relative w-full min-h-[390px] flex-1 overflow-hidden rounded border border-slate-800">
        <div ref={containerRef} className="absolute inset-0" />
        {/* Top-left overlay: OHLC readout (always-on, TradingView-style)
            stacked above the signal chip (hover-only). A flex column, not
            two independently-positioned corners, so the two never overlap
            regardless of either one's content height. */}
        <div className="pointer-events-none absolute left-3 top-3 z-10 flex flex-col items-start gap-2">
          {hoveredCandle && (
            <div className="flex items-center gap-3 rounded border border-slate-700 bg-slate-900/95 px-3 py-1.5 text-xs shadow-lg">
              <span>
                <span className="text-slate-500">{'O '}</span>
                <span style={{ color: ohlcColor }}>{formatPrice(hoveredCandle.open)}</span>
              </span>
              <span>
                <span className="text-slate-500">{'H '}</span>
                <span style={{ color: ohlcColor }}>{formatPrice(hoveredCandle.high)}</span>
              </span>
              <span>
                <span className="text-slate-500">{'L '}</span>
                <span style={{ color: ohlcColor }}>{formatPrice(hoveredCandle.low)}</span>
              </span>
              <span>
                <span className="text-slate-500">{'C '}</span>
                <span style={{ color: ohlcColor }}>{formatPrice(hoveredCandle.close)}</span>
              </span>
              <span>
                <span className="text-slate-500">{'Vol '}</span>
                <span className="text-slate-300">
                  {hoveredCandle.volume.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </span>
              </span>
            </div>
          )}
          {hoveredSignal && (
            <div className="max-w-xs rounded border border-slate-700 bg-slate-900/95 px-3 py-2 text-xs shadow-lg">
              <div className="font-semibold text-slate-100">
                {hoveredSignal.signal} · {hoveredSignal.signalType ?? 'UNKNOWN'}
              </div>
              <div className="mt-1 text-slate-400">
                SL {hoveredSignal.slPrice !== null ? hoveredSignal.slPrice.toLocaleString() : '—'}
                {hoveredSignal.slPct !== null ? ` (${hoveredSignal.slPct.toFixed(2)}%)` : ''}
                {hoveredSignal.slStrategy ? ` · ${hoveredSignal.slStrategy}` : ''}
              </div>
              <div className="mt-1 text-slate-400">
                TP1 {hoveredSignal.tp1 !== null ? hoveredSignal.tp1.toLocaleString() : '—'}
                {' · TP2 '}{hoveredSignal.tp2 !== null ? hoveredSignal.tp2.toLocaleString() : '—'}
                {' · TP3 '}{hoveredSignal.tp3 !== null ? hoveredSignal.tp3.toLocaleString() : '—'}
              </div>
            </div>
          )}
        </div>
      </div>
      {!data.hasAdx && (
        <div className="flex h-10 shrink-0 items-center justify-center rounded border border-dashed border-slate-700 bg-slate-900/30 text-sm text-slate-500">
          ADX not computed for this instrument
        </div>
      )}
    </div>
  );
}
