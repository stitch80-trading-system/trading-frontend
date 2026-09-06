import { describe, expect, it } from 'vitest';
import { getProvenanceBadgeState } from './provenance';

/**
 * The security-relevant property under test: only the exact string
 * 'venue' ever produces the venue (calm) badge state. Anything else —
 * including null and values this function has never seen before — must
 * come back as a non-venue tone, so a bug that drops or garbles
 * data_source can never render a proxy or unlabelled series as venue.
 */
describe('getProvenanceBadgeState', () => {
  it('maps venue to the venue tone', () => {
    expect(getProvenanceBadgeState('venue').tone).toBe('venue');
  });

  it('maps proxy to the proxy tone and spells out the consequence', () => {
    const state = getProvenanceBadgeState('proxy');
    expect(state.tone).toBe('proxy');
    expect(state.label.toLowerCase()).toContain('may not gate capital');
  });

  it('maps unknown to a non-venue tone', () => {
    const state = getProvenanceBadgeState('unknown');
    expect(state.tone).not.toBe('venue');
    expect(state.tone).toBe('unknown');
  });

  it('maps null to a non-venue tone', () => {
    const state = getProvenanceBadgeState(null);
    expect(state.tone).not.toBe('venue');
    expect(state.tone).toBe('unknown');
  });

  it('maps an unrecognised string to a non-venue tone', () => {
    const state = getProvenanceBadgeState('totally-bogus');
    expect(state.tone).not.toBe('venue');
    expect(state.tone).toBe('unknown');
  });

  it('maps mixed to its own loudest tone, distinct from venue', () => {
    const state = getProvenanceBadgeState('mixed');
    expect(state.tone).toBe('mixed');
    expect(state.tone).not.toBe('venue');
  });
});
