import { describe, expect, it } from 'vitest';
import {
  classifyPf,
  compareByTest,
  concentrationStatus,
  highlightsGate,
  parseMetrics,
  pool,
  type Contribution,
  type WindowStats,
} from './stats';

function stats(trades: number, profitFactor: number | null): WindowStats {
  return { trades, profitFactor, grossProfit: 0, grossLoss: 0, returnPct: null, maxDdPct: null, winRate: null };
}

function contribution(series: string, grossProfit: number, grossLoss: number, trades = 1): Contribution {
  return { series, trades, grossProfit, grossLoss };
}

describe('parseMetrics', () => {
  it('returns null for null or a non-object', () => {
    for (const bad of [null, undefined, 1, 'x', []]) expect(parseMetrics(bad)).toBeNull();
  });

  it('maps the metrics keys', () => {
    expect(
      parseMetrics({
        total: 30,
        profit_factor: 1.5,
        gross_profit: 300,
        gross_loss: 200,
        return_pct: 12,
        max_dd_pct: 8,
        win_rate: 40,
      }),
    ).toEqual({
      trades: 30,
      profitFactor: 1.5,
      grossProfit: 300,
      grossLoss: 200,
      returnPct: 12,
      maxDdPct: 8,
      winRate: 40,
    });
  });

  it('turns missing or non-finite numbers into null or 0', () => {
    expect(parseMetrics({ profit_factor: Infinity, return_pct: 'x', gross_loss: NaN })).toEqual(stats(0, null));
  });
});

describe('classifyPf', () => {
  it('classifies by trade count and profit factor', () => {
    expect(classifyPf(null)).toBe('no-trades');
    expect(classifyPf(stats(0, null))).toBe('no-trades');
    expect(classifyPf(stats(19, 2))).toBe('noise');
    expect(classifyPf(stats(20, 2))).toBe('usable');
    expect(classifyPf(stats(20, null))).toBe('no-losses');
    expect(classifyPf(stats(5, null))).toBe('noise');
  });
});

describe('compareByTest', () => {
  const sorted = (rows: { key: string; test: WindowStats | null }[]) => rows.sort(compareByTest).map((r) => r.key);

  it('never ranks a 5-trade PF 9.0 above a 20-trade PF 0.5', () => {
    expect(
      sorted([
        { key: 'thin', test: stats(5, 9) },
        { key: 'solid', test: stats(20, 0.5) },
      ]),
    ).toEqual(['solid', 'thin']);
  });

  it('orders usable rows by PF with no-losses last, then noise by trade count, then no trades', () => {
    expect(
      sorted([
        { key: 'none', test: null },
        { key: 'luckyNoise', test: stats(13, 71.25) },
        { key: 'noiseB', test: stats(19, 0.2) },
        { key: 'noiseA', test: stats(19, null) },
        { key: 'noLoss', test: stats(25, null) },
        { key: 'b', test: stats(25, 2) },
        { key: 'a', test: stats(25, 2) },
        { key: 'best', test: stats(25, 3) },
      ]),
    ).toEqual(['best', 'a', 'b', 'noLoss', 'noiseA', 'noiseB', 'luckyNoise', 'none']);
  });
});

describe('highlightsGate', () => {
  it('never highlights a pool that breaches or is too small to judge', () => {
    expect(highlightsGate(stats(200, 1.59), { seriesCount: 33, status: 'breach' })).toBe(false);
    expect(highlightsGate(stats(27, 4.47), { seriesCount: 2, status: 'not_applicable' })).toBe(false);
  });

  it('highlights a passing pool', () => {
    expect(highlightsGate(stats(200, 1.6), { seriesCount: 33, status: 'pass' })).toBe(true);
  });

  it('applies the single-series rule to one series', () => {
    expect(highlightsGate(stats(20, 1.6))).toBe(true);
    expect(highlightsGate(stats(20, 1.6), { seriesCount: 1, status: 'not_applicable' })).toBe(true);
    expect(highlightsGate(stats(19, 1.6))).toBe(false);
    expect(highlightsGate(stats(20, 1.49))).toBe(false);
    expect(highlightsGate(null)).toBe(false);
  });
});

describe('pool', () => {
  it('returns null for an empty pool', () => {
    expect(pool([])).toBeNull();
  });

  it('reports share, top series and ex-top PF', () => {
    const result = pool([
      contribution('A', 780, 100, 10),
      contribution('B', 110, 100, 20),
      contribution('C', 110, 100, 30),
    ])!;
    expect(result.trades).toBe(60);
    expect(result.seriesCount).toBe(3);
    expect(result.profitFactor).toBeCloseTo(1000 / 300);
    expect(result.grossProfit).toBe(1000);
    expect(result.grossLoss).toBe(300);
    expect(result.topShare).toBeCloseTo(0.78);
    expect(result.topSeries).toBe('A');
    expect(result.exTopProfitFactor).toBeCloseTo(220 / 200);
  });

  it('sums a repeated series first', () => {
    const result = pool([contribution('A', 400, 50), contribution('A', 380, 50), contribution('B', 220, 200)])!;
    expect(result.seriesCount).toBe(2);
    expect(result.trades).toBe(3);
    expect(result.topShare).toBeCloseTo(0.78);
    expect(result.topSeries).toBe('A');
  });

  it('has no share when gross profit is zero', () => {
    const result = pool([contribution('A', 0, 10), contribution('B', 0, 5)])!;
    expect(result.profitFactor).toBe(0);
    expect(result.topShare).toBeNull();
    expect(result.topSeries).toBeNull();
    expect(result.exTopProfitFactor).toBeNull();
  });

  it('has no ex-top for a single series', () => {
    const result = pool([contribution('A', 30, 10)])!;
    expect(result.topShare).toBe(1);
    expect(result.topSeries).toBe('A');
    expect(result.exTopProfitFactor).toBeNull();
  });

  it('turns infinite profit factors into null', () => {
    const result = pool([contribution('A', 30, 0), contribution('B', 10, 0)])!;
    expect(result.profitFactor).toBeNull();
    expect(result.exTopProfitFactor).toBeNull();
  });

  it('breaks a share tie on the smallest key', () => {
    expect(pool([contribution('B', 50, 10), contribution('A', 50, 10)])!.topSeries).toBe('A');
  });

  it('rejects negative gross figures', () => {
    expect(() => pool([contribution('A', -1, 10)])).toThrow('A');
    expect(() => pool([contribution('A', 1, -10)])).toThrow('A');
  });

  it('passes a share of exactly 0.2 across six series', () => {
    const result = pool([
      contribution('A', 200, 20),
      ...['B', 'C', 'D', 'E', 'F'].map((s) => contribution(s, 160, 160)),
    ])!;
    expect(result.topShare).toBe(0.2);
    expect(result.exTopProfitFactor).toBe(1);
    expect(concentrationStatus(result.topShare, result.seriesCount)).toBe('pass');
  });
});

describe('concentrationStatus', () => {
  it('covers all outcomes', () => {
    expect(concentrationStatus(1, 1)).toBe('not_applicable');
    expect(concentrationStatus(0.5, 4)).toBe('not_applicable');
    expect(concentrationStatus(null, 10)).toBe('pass');
    expect(concentrationStatus(0.2, 5)).toBe('pass');
    expect(concentrationStatus(0.2001, 5)).toBe('breach');
  });
});
