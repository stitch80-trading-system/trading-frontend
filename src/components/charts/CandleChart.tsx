'use client';

import { useEffect, useRef } from 'react';
import {
  createChart,
  createSeriesMarkers,
  CandlestickSeries,
  LineSeries,
  ColorType,
  LineStyle,
  type IChartApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import type { CandlesResponse, IndicatorPoint } from '@/lib/types';

interface CandleChartProps {
  data: CandlesResponse;
  chartApiRef: React.RefObject<IChartApi | null>;
}

const BUY_COLOR = '#26a69a';
const SELL_COLOR = '#ef5350';
// EMA(34) ribbon: one hue for all three bounds so it reads as a band, not
// three unrelated series.
const RIBBON_COLOR = '#7dd3fc';
// EMA(8) / EMA(21): two colors visually distinct from the ribbon and from
// each other.
const EMA8_COLOR = '#f472b6';
const EMA21_COLOR = '#facc15';
const ADX_COLOR = '#c084fc';
// Gap markers must read as clearly different from BUY/SELL signal markers.
const GAP_MARKER_COLOR = '#f97316';

function toLinePoint(point: IndicatorPoint) {
  return { time: point.time as UTCTimestamp, value: point.value };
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
export function CandleChart({ data, chartApiRef }: CandleChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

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
      timeScale: { borderColor: '#1f2937', timeVisible: true, secondsVisible: false },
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
      .addSeries(LineSeries, { color: RIBBON_COLOR, lineWidth: 1, title: 'EMA34 High', priceLineVisible: false }, 0)
      .setData(data.indicators.ema34High.map(toLinePoint));
    chart
      .addSeries(LineSeries, { color: RIBBON_COLOR, lineWidth: 2, title: 'EMA34 Close', priceLineVisible: false }, 0)
      .setData(data.indicators.ema34Close.map(toLinePoint));
    chart
      .addSeries(LineSeries, { color: RIBBON_COLOR, lineWidth: 1, title: 'EMA34 Low', priceLineVisible: false }, 0)
      .setData(data.indicators.ema34Low.map(toLinePoint));

    chart
      .addSeries(LineSeries, { color: EMA8_COLOR, lineWidth: 2, title: 'EMA8', priceLineVisible: false }, 0)
      .setData(data.indicators.ema8.map(toLinePoint));
    chart
      .addSeries(LineSeries, { color: EMA21_COLOR, lineWidth: 2, title: 'EMA21', priceLineVisible: false }, 0)
      .setData(data.indicators.ema21.map(toLinePoint));

    // Signal markers: BUY below the bar (green, up arrow), SELL above (red,
    // down arrow). The engine only ever emits BUY/SELL — no exit signals.
    const signalMarkers: SeriesMarker<Time>[] = data.signals.map((signal) => ({
      time: signal.time as UTCTimestamp,
      position: signal.signal === 'BUY' ? 'belowBar' : 'aboveBar',
      color: signal.signal === 'BUY' ? BUY_COLOR : SELL_COLOR,
      shape: signal.signal === 'BUY' ? 'arrowUp' : 'arrowDown',
      text: signal.signalType ?? signal.signal,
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

    // Cleanup runs on every dep change (new data) and on unmount. React 18
    // StrictMode double-invokes this effect once in dev — since everything
    // above is synchronous (no awaited gap between createChart and this
    // return), that just creates-and-immediately-tears-down one throwaway
    // chart before the real one, which is harmless.
    return () => {
      chart.remove();
      if (chartApiRef.current === chart) {
        chartApiRef.current = null;
      }
    };
  }, [data, chartApiRef]);

  return (
    <div className="flex flex-col gap-2">
      <div ref={containerRef} className="h-[520px] w-full rounded border border-slate-800" />
      {!data.hasAdx && (
        <div className="flex h-24 items-center justify-center rounded border border-dashed border-slate-700 bg-slate-900/30 text-sm text-slate-500">
          ADX not computed for this instrument
        </div>
      )}
    </div>
  );
}
