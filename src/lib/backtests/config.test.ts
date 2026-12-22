import { describe, expect, it } from 'vitest';
import {
  ENTRY_TOGGLES,
  FILTER_KEYS,
  SHIPPED_CONFIG,
  STOP_STRATEGIES,
  VARIANTS,
  filterKey,
  firstParam,
  isShipped,
  parseConfig,
  parseRunId,
  parseScope,
} from './config';

describe('constants', () => {
  it('lists the sweep dimensions', () => {
    expect(VARIANTS).toHaveLength(6);
    expect(STOP_STRATEGIES).toHaveLength(3);
    expect(FILTER_KEYS).toHaveLength(6);
    expect(ENTRY_TOGGLES).toHaveLength(15);
    expect(new Set(ENTRY_TOGGLES).size).toBe(15);
    expect(ENTRY_TOGGLES).toContain('E,M,R');
    expect(ENTRY_TOGGLES).toContain('E,M,R,V');
    expect(ENTRY_TOGGLES).toContain('V');
  });
});

describe('firstParam', () => {
  it('takes the first of a repeated param', () => {
    expect(firstParam(['a', 'b'])).toBe('a');
    expect(firstParam('a')).toBe('a');
    expect(firstParam(undefined)).toBeUndefined();
  });
});

describe('filterKey', () => {
  it('joins mode and threshold', () => {
    expect(filterKey({ filterMode: 'ADX', filterThreshold: 25 })).toBe('ADX-25');
    expect(filterKey({ filterMode: 'NONE', filterThreshold: null })).toBe('NONE');
  });
});

describe('parseConfig', () => {
  it('returns the shipped config for no params', () => {
    expect(parseConfig({})).toEqual(SHIPPED_CONFIG);
    expect(isShipped(parseConfig({}))).toBe(true);
  });

  it('reads every key', () => {
    const config = parseConfig({ variant: 'V3-BE1R', stop: 'RECENT_SWING', filter: 'ADX-25', toggles: 'E,V' });
    expect(config).toEqual({
      variant: 'V3-BE1R',
      stopStrategy: 'RECENT_SWING',
      filterMode: 'ADX',
      filterThreshold: 25,
      entryToggles: 'E,V',
    });
    expect(isShipped(config)).toBe(false);
  });

  it('reads the ATR filter with no threshold', () => {
    const config = parseConfig({ filter: 'ATR' });
    expect(config.filterMode).toBe('ATR');
    expect(config.filterThreshold).toBeNull();
  });

  it('falls back to shipped values for unknown params', () => {
    expect(parseConfig({ variant: '__proto__' })).toEqual(SHIPPED_CONFIG);
    expect(parseConfig({ filter: 'ADX-99' })).toEqual(SHIPPED_CONFIG);
    expect(parseConfig({ stop: 'x', toggles: 'R,E' })).toEqual(SHIPPED_CONFIG);
  });

  it('uses the first of repeated params', () => {
    expect(parseConfig({ variant: ['V4-BE2R', 'V5-Multi'] }).variant).toBe('V4-BE2R');
  });
});

describe('parseScope', () => {
  it('defaults to all, all, yes', () => {
    expect(parseScope({})).toEqual({ interval: 'all', tier: 'all', eligible: 'yes' });
    expect(parseScope({ interval: '1w', tier: 'D', eligible: 'no' })).toEqual({
      interval: 'all',
      tier: 'all',
      eligible: 'yes',
    });
  });

  it('reads valid values, first of repeated', () => {
    expect(parseScope({ interval: '4h', tier: ['A', 'B'], eligible: 'all' })).toEqual({
      interval: '4h',
      tier: 'A',
      eligible: 'all',
    });
  });
});

describe('parseRunId', () => {
  it('distinguishes absent, valid and invalid', () => {
    expect(parseRunId(undefined)).toBeNull();
    expect(parseRunId('5')).toBe(5);
    expect(parseRunId(['5', 'abc'])).toBe(5);
    expect(parseRunId('2147483647')).toBe(2147483647);
    for (const bad of ['abc', '0', '-1', '1.5', '', '99999999999', '2147483648']) {
      expect(parseRunId(bad)).toBe('invalid');
    }
  });
});
