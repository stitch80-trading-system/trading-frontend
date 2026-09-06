import { describe, expect, it } from 'vitest';
import { classifyGap, detectGaps, findFlatBars, resolveQualityState } from './gaps';
import { intervalToSeconds } from './intervals';
import type { Gap, Quality } from './types';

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

// All dates below are real UTC calendar dates so the day-of-week maths is
// genuine, not a stand-in. 2024-01-05 is a Friday, 01-06/01-07 the
// following Saturday/Sunday, 01-08 the Monday after.
describe('classifyGap', () => {
  const oneDay = 86400;
  const fri = 1704412800; // 2024-01-05T00:00:00Z
  const mon = 1704672000; // 2024-01-08T00:00:00Z
  const thu = 1704326400; // 2024-01-04T00:00:00Z
  const tue = 1704758400; // 2024-01-09T00:00:00Z

  it('classifies a gap covering exactly Saturday and Sunday as weekend', () => {
    // Fri -> Mon, missing Sat 01-06 and Sun 01-07.
    const gap: Gap = { afterTime: fri, beforeTime: mon, missingBars: 2 };
    expect(classifyGap(gap, oneDay)).toBe('weekend');
  });

  it('classifies Friday + Saturday + Sunday (a holiday Friday) as other', () => {
    // Thu -> Mon, missing Fri 01-05, Sat 01-06 and Sun 01-07 — a holiday
    // Friday extending the weekend.
    const gap: Gap = { afterTime: thu, beforeTime: mon, missingBars: 3 };
    expect(classifyGap(gap, oneDay)).toBe('other');
  });

  it('classifies Saturday + Sunday + Monday as other', () => {
    // Fri -> Tue, missing Sat 01-06, Sun 01-07 and Mon 01-08.
    const gap: Gap = { afterTime: fri, beforeTime: tue, missingBars: 3 };
    expect(classifyGap(gap, oneDay)).toBe('other');
  });

  it('classifies a mid-week gap as other', () => {
    // Mon 2024-01-01 -> Wed 2024-01-03, missing Tue 01-02.
    const monday = 1704067200;
    const wednesday = 1704240000;
    const gap: Gap = { afterTime: monday, beforeTime: wednesday, missingBars: 1 };
    expect(classifyGap(gap, oneDay)).toBe('other');
  });

  it('classifies missingBars === 0 as other regardless of the dates involved', () => {
    // A sub-step delta (the out-of-cadence case detectGaps reports) has no
    // missing timestamps to check at all, even though afterTime/beforeTime
    // here happen to fall on a Friday.
    const gap: Gap = { afterTime: fri, beforeTime: fri + 3600, missingBars: 0 };
    expect(classifyGap(gap, oneDay)).toBe('other');
  });

  it('classifies a multi-week gap covering several full weekends plus weekdays as other', () => {
    // Mon 2024-01-01 -> Mon 2024-01-15: two weekends (01-06/07, 01-13/14)
    // but every weekday in between is also missing.
    const start = 1704067200; // 2024-01-01T00:00:00Z (Monday)
    const twoWeeksLater = start + oneDay * 14; // 2024-01-15T00:00:00Z (Monday)
    const gap: Gap = { afterTime: start, beforeTime: twoWeeksLater, missingBars: 13 };
    expect(classifyGap(gap, oneDay)).toBe('other');
  });
});

describe('resolveQualityState', () => {
  function quality(gaps: Gap[]): Quality {
    return { gaps, flatBars: [], gapCheck: 'ok', indicatorHoles: [] };
  }

  it('is "clean-apart-from-weekends", not "clean", for a proxy series with only weekend gaps', () => {
    const gaps: Gap[] = [{ afterTime: 1704412800, beforeTime: 1704672000, missingBars: 2, kind: 'weekend' }];
    const state = resolveQualityState(quality(gaps), false);
    expect(state).toBe('clean-apart-from-weekends');
    expect(state).not.toBe('clean');
  });

  it('is "issues" for a proxy series with one other gap', () => {
    const gaps: Gap[] = [{ afterTime: 1704067200, beforeTime: 1704240000, missingBars: 1, kind: 'other' }];
    expect(resolveQualityState(quality(gaps), false)).toBe('issues');
  });

  it('is "issues" for a venue-shaped weekend gap, proving venue is unaffected', () => {
    // Same Fri->Mon shape classifyGap calls 'weekend' on a proxy series —
    // but queries.ts never runs classification for venue data, so a venue
    // gap is always tagged 'other' regardless of which days it spans.
    // resolveQualityState must trust `kind`, not re-derive weekend-ness
    // from the gap's shape itself.
    const shape = { afterTime: 1704412800, beforeTime: 1704672000, missingBars: 2 };
    expect(classifyGap(shape, 86400)).toBe('weekend'); // sanity: the shape IS weekend-like
    const venueGaps: Gap[] = [{ ...shape, kind: 'other' }];
    expect(resolveQualityState(quality(venueGaps), false)).toBe('issues');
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
