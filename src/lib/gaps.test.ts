import { describe, expect, it } from 'vitest';
import { detectGaps, findFlatBars } from './gaps';
import { intervalToSeconds } from './intervals';

describe('intervalToSeconds', () => {
  it('parses hours', () => {
    expect(intervalToSeconds('4h')).toBe(14400);
  });

  it('parses days', () => {
    expect(intervalToSeconds('1d')).toBe(86400);
  });

  it('parses minutes and weeks', () => {
    expect(intervalToSeconds('15m')).toBe(900);
    expect(intervalToSeconds('2w')).toBe(1209600);
  });

  it('returns null for unparseable input', () => {
    expect(intervalToSeconds('bogus')).toBeNull();
    expect(intervalToSeconds('')).toBeNull();
    expect(intervalToSeconds('4x')).toBeNull();
    expect(intervalToSeconds('h4')).toBeNull();
    expect(intervalToSeconds('0h')).toBeNull();
  });
});

describe('detectGaps', () => {
  it('returns an empty array for empty input', () => {
    expect(detectGaps([], 14400)).toEqual([]);
  });

  it('returns an empty array for a single element', () => {
    expect(detectGaps([1704067200], 14400)).toEqual([]);
  });

  it('finds no gaps when every delta matches the step', () => {
    const times = [0, 14400, 28800, 43200];
    expect(detectGaps(times, 14400)).toEqual([]);
  });

  it('reports a missing bar for a doubled delta', () => {
    const times = [0, 14400, 43200]; // one 4h bar missing between 14400 and 43200
    expect(detectGaps(times, 14400)).toEqual([
      { afterTime: 14400, beforeTime: 43200, missingBars: 1 },
    ]);
  });

  it('reports several missing bars for a larger delta', () => {
    const times = [0, 14400 * 5];
    expect(detectGaps(times, 14400)).toEqual([
      { afterTime: 0, beforeTime: 14400 * 5, missingBars: 4 },
    ]);
  });

  it('flags a delta smaller than the step as a deviation with zero missing bars', () => {
    const times = [0, 7200, 21600]; // 7200 < 14400 step
    expect(detectGaps(times, 14400)).toEqual([{ afterTime: 0, beforeTime: 7200, missingBars: 0 }]);
  });

  it('does not apply weekend or calendar special-casing', () => {
    // Venue data is 24/7; a multi-day daily-bar gap is reported the same way
    // regardless of which days of the week it spans.
    const oneDay = 86400;
    const times = [0, oneDay, oneDay * 4];
    expect(detectGaps(times, oneDay)).toEqual([
      { afterTime: oneDay, beforeTime: oneDay * 4, missingBars: 2 },
    ]);
  });
});

describe('findFlatBars', () => {
  it('returns times where high equals low', () => {
    const candles = [
      { time: 1, open: 10, high: 11, low: 9, close: 10.5, volume: 100 },
      { time: 2, open: 10, high: 10, low: 10, close: 10, volume: 0 },
      { time: 3, open: 10, high: 12, low: 8, close: 11, volume: 50 },
    ];
    expect(findFlatBars(candles)).toEqual([2]);
  });

  it('returns an empty array when no bars are flat', () => {
    const candles = [{ time: 1, open: 10, high: 11, low: 9, close: 10.5, volume: 100 }];
    expect(findFlatBars(candles)).toEqual([]);
  });

  it('returns an empty array for empty input', () => {
    expect(findFlatBars([])).toEqual([]);
  });
});
