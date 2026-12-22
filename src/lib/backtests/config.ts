export interface StrategyConfig {
  variant: string;
  stopStrategy: string;
  filterMode: string;
  filterThreshold: number | null;
  entryToggles: string;
}

/** Mirrors SHIPPED_CONFIG in backtest-analyzer/ema_wave/selection.py — a change there must be made here. */
export const SHIPPED_CONFIG: StrategyConfig = {
  variant: 'V1-SL',
  stopStrategy: 'ATR_OFFSET',
  filterMode: 'NONE',
  filterThreshold: null,
  entryToggles: 'E,M,R',
};

export const VARIANTS: readonly string[] = ['V1-SL', 'V2-NoSL', 'V3-BE1R', 'V4-BE2R', 'V5-Multi', 'V6-MBE1R'];

export const STOP_STRATEGIES: readonly string[] = ['ATR_OFFSET', 'RECENT_SWING', 'RIBBON_OFFSET'];

export const FILTER_KEYS: readonly string[] = ['NONE', 'ATR', 'ADX-15', 'ADX-20', 'ADX-25', 'ADX-30'];

/** The 15 non-empty subsets of E,M,R,V, letters kept in that order. */
export const ENTRY_TOGGLES: readonly string[] = [
  'E',
  'M',
  'R',
  'V',
  'E,M',
  'E,R',
  'E,V',
  'M,R',
  'M,V',
  'R,V',
  'E,M,R',
  'E,M,V',
  'E,R,V',
  'M,R,V',
  'E,M,R,V',
];

export type RawParams = Record<string, string | string[] | undefined>;

export function firstParam(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export function filterKey(c: Pick<StrategyConfig, 'filterMode' | 'filterThreshold'>): string {
  return c.filterThreshold === null ? c.filterMode : `${c.filterMode}-${c.filterThreshold}`;
}

function oneOf<T extends string>(v: string | string[] | undefined, allowed: readonly T[], fallback: T): T {
  const value = firstParam(v);
  return allowed.find((a) => a === value) ?? fallback;
}

export function parseConfig(p: RawParams): StrategyConfig {
  const [filterMode, threshold] = oneOf(p.filter, FILTER_KEYS, filterKey(SHIPPED_CONFIG)).split('-');

  return {
    variant: oneOf(p.variant, VARIANTS, SHIPPED_CONFIG.variant),
    stopStrategy: oneOf(p.stop, STOP_STRATEGIES, SHIPPED_CONFIG.stopStrategy),
    filterMode,
    filterThreshold: threshold === undefined ? null : Number(threshold),
    entryToggles: oneOf(p.toggles, ENTRY_TOGGLES, SHIPPED_CONFIG.entryToggles),
  };
}

export function isShipped(c: StrategyConfig): boolean {
  return (
    c.variant === SHIPPED_CONFIG.variant &&
    c.stopStrategy === SHIPPED_CONFIG.stopStrategy &&
    filterKey(c) === filterKey(SHIPPED_CONFIG) &&
    c.entryToggles === SHIPPED_CONFIG.entryToggles
  );
}

export interface Scope {
  interval: 'all' | '1d' | '4h';
  tier: 'all' | 'A' | 'B' | 'C';
  eligible: 'yes' | 'all';
}

export function parseScope(p: RawParams): Scope {
  return {
    interval: oneOf<Scope['interval']>(p.interval, ['all', '1d', '4h'], 'all'),
    tier: oneOf<Scope['tier']>(p.tier, ['all', 'A', 'B', 'C'], 'all'),
    eligible: oneOf<Scope['eligible']>(p.eligible, ['yes', 'all'], 'yes'),
  };
}

const INT4_MAX = 2147483647;

/** null when absent; 'invalid' for anything that is not a positive int4. */
export function parseRunId(v: string | string[] | undefined): number | null | 'invalid' {
  const value = firstParam(v);
  if (value === undefined) return null;
  const id = /^\d+$/.test(value) ? Number(value) : 0;
  return id >= 1 && id <= INT4_MAX ? id : 'invalid';
}
