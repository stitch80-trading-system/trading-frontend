import { describe, expect, it } from 'vitest';
import type { SeriesSummary } from '@/lib/types';
import {
  DEFAULT_INTERVAL,
  DEFAULT_SYMBOL,
  resolveIntervalForSymbol,
  resolveSelection,
  symbolHasProxyData,
} from './utils';

function series(symbol: string, interval: string, dataSource: SeriesSummary['dataSource'] = 'venue'): SeriesSummary {
  return { symbol, interval, barCount: 1, firstTime: 0, lastTime: 1, hasAdx: false, dataSource };
}

describe('resolveSelection', () => {
  it('returns empty strings for an empty series list', () => {
    expect(resolveSelection([], { symbol: 'BTCUSDT', interval: '4h' })).toEqual({ symbol: '', interval: '' });
  });

  it('keeps the current selection when it still exists', () => {
    const list = [series('BTCUSDT', '4h'), series('BTCUSDT', '1d'), series('ETHUSDT', '4h')];
    expect(resolveSelection(list, { symbol: 'ETHUSDT', interval: '4h' })).toEqual({
      symbol: 'ETHUSDT',
      interval: '4h',
    });
  });

  it('invalidates the interval when the symbol changes to one that lacks it, falling back to the default interval', () => {
    // Current selection is SOLUSDT/1d, but SOLUSDT only has 4h in this list.
    const list = [series('SOLUSDT', '4h'), series('BTCUSDT', '1d')];
    expect(resolveSelection(list, { symbol: 'SOLUSDT', interval: '1d' })).toEqual({
      symbol: 'SOLUSDT',
      interval: '4h',
    });
  });

  it('falls back to the default symbol when the current symbol no longer exists', () => {
    const list = [series('ETHUSDT', '4h'), series(DEFAULT_SYMBOL, DEFAULT_INTERVAL)];
    expect(resolveSelection(list, { symbol: 'XRPUSDT', interval: '4h' })).toEqual({
      symbol: DEFAULT_SYMBOL,
      interval: DEFAULT_INTERVAL,
    });
  });

  it('falls back to the first available symbol when neither the current nor the default symbol exists', () => {
    const list = [series('ETHUSDT', '1d'), series('SOLUSDT', '4h')];
    expect(resolveSelection(list, { symbol: 'XRPUSDT', interval: '4h' })).toEqual({
      symbol: 'ETHUSDT',
      interval: '1d',
    });
  });
});

describe('resolveIntervalForSymbol', () => {
  it('keeps the current interval when it is available for the symbol', () => {
    const list = [series('BTCUSDT', '4h'), series('BTCUSDT', '1d')];
    expect(resolveIntervalForSymbol(list, 'BTCUSDT', '1d')).toBe('1d');
  });

  it('falls back to the default interval when the current one is unavailable', () => {
    const list = [series('BTCUSDT', DEFAULT_INTERVAL), series('BTCUSDT', '1d')];
    expect(resolveIntervalForSymbol(list, 'BTCUSDT', '15m')).toBe(DEFAULT_INTERVAL);
  });

  it('falls back to the first available interval when neither the current nor the default exists', () => {
    const list = [series('BTCUSDT', '1d'), series('BTCUSDT', '1w')];
    expect(resolveIntervalForSymbol(list, 'BTCUSDT', '15m')).toBe('1d');
  });

  it('returns an empty string when the symbol has no intervals at all', () => {
    expect(resolveIntervalForSymbol([], 'BTCUSDT', '4h')).toBe('');
  });
});

describe('symbolHasProxyData', () => {
  it('is false when every entry for the symbol is venue', () => {
    const list = [series('BTCUSDT', '4h'), series('BTCUSDT', '1d')];
    expect(symbolHasProxyData(list, 'BTCUSDT')).toBe(false);
  });

  it('is true when any entry for the symbol is proxy', () => {
    const list = [series('GOLD', '1d', 'proxy')];
    expect(symbolHasProxyData(list, 'GOLD')).toBe(true);
  });

  it('does not flag a different symbol that happens to be proxy', () => {
    const list = [series('GOLD', '1d', 'proxy'), series('XAUUSDT', '1d', 'venue')];
    expect(symbolHasProxyData(list, 'XAUUSDT')).toBe(false);
  });

  it('is false for a symbol not present in the list', () => {
    expect(symbolHasProxyData([], 'GOLD')).toBe(false);
  });
});
