import { describe, expect, it } from 'vitest';
import {
  buildSelectionRows,
  chartHref,
  decodeSegment,
  mergeConfigRows,
  inScope,
  l0Note,
  trainBreaches,
  mergeInstrumentRows,
  poolWindow,
  reproducesStored,
  selectionScopeMatches,
  seriesHref,
  splitSeriesKey,
  type RawInstrumentCell,
  type SelectionCell,
  type StoredSelection,
} from './rows';
import { SHIPPED_CONFIG } from './config';

const metrics = (total: number, grossProfit: number, grossLoss: number) => ({
  total,
  gross_profit: grossProfit,
  gross_loss: grossLoss,
  profit_factor: grossLoss > 0 ? grossProfit / grossLoss : null,
});

const cell = (over: Partial<RawInstrumentCell>): RawInstrumentCell => ({
  symbol: 'XYZ:GOLD',
  interval: '4h',
  venue: 'hyperliquid',
  clusterId: 'metals',
  underlying: 'GOLD',
  tier: 'B',
  capitalEligible: false,
  costsModelled: true,
  evalWindow: 'train',
  metrics: null,
  ...over,
});

describe('mergeInstrumentRows', () => {
  it('merges train and test into one row per series', () => {
    const rows = mergeInstrumentRows([
      cell({ evalWindow: 'train', metrics: metrics(30, 200, 100) }),
      cell({ evalWindow: 'test', metrics: metrics(10, 50, 100) }),
      cell({ interval: '1d', evalWindow: 'test' }),
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[0].train?.profitFactor).toBe(2);
    expect(rows[0].test?.trades).toBe(10);
  });

  it('keeps a series whose metrics are all null', () => {
    const rows = mergeInstrumentRows([cell({ evalWindow: 'train' }), cell({ evalWindow: 'test' })]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ symbol: 'XYZ:GOLD', train: null, test: null });
    expect(poolWindow(rows, 'test')).toBeNull();
  });
});

describe('inScope', () => {
  const [row] = mergeInstrumentRows([cell({})]);

  it('applies interval, tier and eligibility together', () => {
    expect(inScope(row, { interval: 'all', tier: 'all', eligible: 'all' })).toBe(true);
    expect(inScope(row, { interval: '4h', tier: 'B', eligible: 'all' })).toBe(true);
    expect(inScope(row, { interval: '4h', tier: 'B', eligible: 'yes' })).toBe(false);
    expect(inScope(row, { interval: '1d', tier: 'all', eligible: 'all' })).toBe(false);
    expect(inScope(row, { interval: 'all', tier: 'A', eligible: 'all' })).toBe(false);
  });
});

describe('selectionScopeMatches', () => {
  const series = { symbol: 'XYZ:GOLD', interval: '4h', family: 'commodity', clusterId: 'metals' };

  it('matches each level on its own field', () => {
    expect(selectionScopeMatches('L0', '*', series)).toBe(true);
    expect(selectionScopeMatches('L2', '4h', series)).toBe(true);
    expect(selectionScopeMatches('L2', '1d', series)).toBe(false);
    expect(selectionScopeMatches('L3', 'commodity', series)).toBe(true);
    expect(selectionScopeMatches('L4', 'metals', series)).toBe(true);
    expect(selectionScopeMatches('L5', 'XYZ:GOLD:4h', series)).toBe(true);
    expect(selectionScopeMatches('L9', '*', series)).toBe(false);
  });
});

describe('buildSelectionRows', () => {
  const stored = (level: string, scopeKey: string): StoredSelection => ({
    level,
    scopeKey,
    config: { variant: 'V1-SL', stopStrategy: 'ATR_OFFSET', filterMode: 'NONE', filterThreshold: null, entryToggles: 'E' },
    train: { trades: 30, profitFactor: 2, series: 1 },
    test: { trades: 5, profitFactor: 0.5, series: 1 },
    gap: 1.5,
    candidates: 10,
    overridesVerified: false,
  });

  const series = (symbol: string, train: unknown, test: unknown, capitalEligible = true): SelectionCell[] =>
    (['train', 'test'] as const).map((evalWindow) => ({
      level: 'L1',
      scopeKey: '*',
      symbol,
      interval: '1d',
      family: 'crypto',
      clusterId: 'c',
      underlying: symbol.replace('-PERP', ''),
      capitalEligible,
      evalWindow,
      metrics: evalWindow === 'train' ? train : test,
    }));

  it('pools only series that qualify on train, and their test cells', () => {
    const [row] = buildSelectionRows(
      [stored('L1', '*')],
      [
        ...series('A', metrics(30, 200, 100), metrics(5, 50, 100)),
        ...series('THIN', metrics(19, 900, 100), metrics(19, 900, 100)),
        ...series('NOLOSS', metrics(30, 100, 0), metrics(5, 900, 100)),
        ...series('NOTEST', metrics(30, 100, 100), null),
        ...series('INELIGIBLE', metrics(30, 900, 100), metrics(30, 900, 100), false),
      ],
    );
    expect(row.trainPool?.seriesCount).toBe(2);
    expect(row.testPool).toMatchObject({ seriesCount: 1, trades: 5, profitFactor: 0.5 });
    expect(row.scopeSeriesCount).toBe(4);
  });

  it('counts distinct underlyings in the test pool', () => {
    const [row] = buildSelectionRows(
      [stored('L1', '*')],
      [
        ...series('A', metrics(30, 200, 100), metrics(5, 50, 100)),
        ...series('A-PERP', metrics(30, 200, 100), metrics(5, 50, 100)),
      ],
    );
    expect(row.testPool?.seriesCount).toBe(2);
    expect(row.testUnderlyings).toBe(1);
  });

  it('counts the selected rows breaching concentration on train, leaving out L0', () => {
    const cells = ['A', 'B', 'C', 'D', 'E'].flatMap((symbol) =>
      series(symbol, metrics(30, symbol === 'A' ? 900 : 100, 100), null),
    );
    // Train pool of 1300 / 500 = 2.6, with A holding 69% of gross profit.
    const trained = { trades: 150, profitFactor: 2.6, series: 5 };
    const rows = buildSelectionRows(
      [
        { ...stored('L0', '*'), train: trained },
        { ...stored('L1', '*'), train: trained },
        stored('L5', 'A:1d'),
      ],
      [...cells, ...cells.map((c) => ({ ...c, level: 'L0' }))],
    );
    expect(trainBreaches(rows)).toEqual({ breaching: 1, selected: 2 });
  });

  it('gives L5 no pools and sorts by level then scope key', () => {
    const rows = buildSelectionRows([stored('L5', 'XYZ:GOLD:1d'), stored('L4', 'b'), stored('L4', 'a')], []);
    expect(rows.map((r) => `${r.level} ${r.scopeKey}`)).toEqual(['L4 a', 'L4 b', 'L5 XYZ:GOLD:1d']);
    expect(rows[2]).toMatchObject({ trainPool: null, testPool: null, scopeSeriesCount: 1 });
  });
});

describe('l0Note', () => {
  const rows = mergeInstrumentRows([cell({ evalWindow: 'train', metrics: metrics(19, 1, 1) })]);
  const scope = { interval: 'all', tier: 'all', eligible: 'yes' } as const;

  it('explains the difference only for the shipped configuration in the default scope', () => {
    expect(l0Note(SHIPPED_CONFIG, scope, rows)).toBe('differs');
    expect(l0Note(SHIPPED_CONFIG, scope, [])).toBeNull();
    expect(l0Note(SHIPPED_CONFIG, { ...scope, eligible: 'all' }, rows)).toBe('not-comparable');
    expect(l0Note(SHIPPED_CONFIG, { ...scope, interval: '1d' }, rows)).toBe('not-comparable');
    expect(l0Note({ ...SHIPPED_CONFIG, entryToggles: 'E' }, scope, rows)).toBeNull();
  });
});

describe('reproducesStored', () => {
  const pooled = (profitFactor: number | null) => ({
    trades: 1,
    seriesCount: 1,
    profitFactor,
    grossProfit: 1,
    grossLoss: 1,
    topShare: 1,
    topSeries: 'A',
    exTopProfitFactor: null,
  });

  it('compares to 3 decimals, with null matching only null', () => {
    expect(reproducesStored(pooled(1.4044), 1.4042)).toBe(true);
    expect(reproducesStored(pooled(1.405), 1.404)).toBe(false);
    expect(reproducesStored(null, null)).toBe(true);
    expect(reproducesStored(pooled(null), 1.4)).toBe(false);
    expect(reproducesStored(null, 1.4)).toBe(false);
  });
});

describe('links and keys', () => {
  it('encodes a colon symbol', () => {
    expect(seriesHref('XYZ:GOLD', '4h', 5)).toBe('/backtests/XYZ%3AGOLD/4h?run=5');
  });

  it('splits a series key at its last colon', () => {
    expect(splitSeriesKey('XYZ:GOLD:4h')).toEqual({ symbol: 'XYZ:GOLD', interval: '4h' });
  });
});

describe('series page', () => {
  const raw = {
    variant: 'V1-SL',
    stopStrategy: 'ATR_OFFSET',
    filterMode: 'ADX',
    filterThreshold: 25,
    entryToggles: 'E',
    filterFidelity: 'engine',
  };

  it('merges a configuration and keeps one with only null metrics', () => {
    const rows = mergeConfigRows([
      { ...raw, evalWindow: 'train', metrics: metrics(30, 200, 100) },
      { ...raw, evalWindow: 'test', metrics: null },
      { ...raw, entryToggles: 'M', evalWindow: 'train', metrics: null },
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[0].train?.trades).toBe(30);
    expect(rows[0].test).toBeNull();
    expect(rows[1]).toMatchObject({ train: null, test: null, filterFidelity: 'engine' });
  });

  it('decodes a colon segment and rejects ones that cannot name a series', () => {
    expect(decodeSegment('XYZ%3AGOLD')).toBe('XYZ:GOLD');
    expect(decodeSegment('XYZ:GOLD')).toBe('XYZ:GOLD');
    expect(decodeSegment('%E0%A4%A')).toBeNull();
    expect(decodeSegment('A%00')).toBeNull();
  });

  it('links a colon symbol to its chart', () => {
    expect(chartHref('XYZ:GOLD', '4h')).toBe('/charts?symbol=XYZ%3AGOLD&interval=4h');
  });
});
