import { describe, expect, it } from 'vitest';
import { firstParam } from './params';

describe('firstParam', () => {
  it('takes the first of a repeated key', () => {
    expect(firstParam(['a', 'b'])).toBe('a');
    expect(firstParam('a')).toBe('a');
    expect(firstParam(undefined)).toBeUndefined();
  });
});
