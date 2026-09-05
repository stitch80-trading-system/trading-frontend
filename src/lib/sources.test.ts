import { describe, expect, it } from 'vitest';
import { isValidSource, SOURCES } from './sources';

/**
 * `isValidSource` is the only thing standing between a user-supplied
 * `source` query param and a table name interpolated into SQL. It's correct
 * today because it uses `Object.prototype.hasOwnProperty.call`, but a
 * later refactor to something like `value in SOURCES` would silently reopen
 * prototype-chain lookups (`__proto__`, `constructor`, `toString`, ...).
 * This file exists to catch that regression.
 */
describe('isValidSource', () => {
  it('accepts every real source key', () => {
    for (const key of Object.keys(SOURCES)) {
      expect(isValidSource(key)).toBe(true);
    }
  });

  it('rejects an unknown string', () => {
    expect(isValidSource('bogus')).toBe(false);
    expect(isValidSource('Live')).toBe(false); // case-sensitive
  });

  it('rejects prototype-chain property names', () => {
    expect(isValidSource('__proto__')).toBe(false);
    expect(isValidSource('constructor')).toBe(false);
    expect(isValidSource('toString')).toBe(false);
    expect(isValidSource('hasOwnProperty')).toBe(false);
  });

  it('rejects an empty string', () => {
    expect(isValidSource('')).toBe(false);
  });

  it('rejects null and undefined', () => {
    // Not valid `string` inputs per the type signature, but a query param
    // that's missing entirely is exactly how a raw value like this could
    // reach this function at runtime, so it must not throw or return true.
    expect(isValidSource(null as unknown as string)).toBe(false);
    expect(isValidSource(undefined as unknown as string)).toBe(false);
  });
});
