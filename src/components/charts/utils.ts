import type { SeriesSummary } from '@/lib/types';

/**
 * Frontend-only helpers for the chart viewer. Deliberately kept out of
 * `src/lib/` — that directory is the verified backend contract (queries,
 * gap/interval math, response types) and this file has nothing to do with
 * it; it just shapes already-fetched data for the UI.
 */

export const DEFAULT_SYMBOL = 'BTCUSDT';
export const DEFAULT_INTERVAL = '4h';

export interface Selection {
  symbol: string;
  interval: string;
}

/** Epoch seconds -> "YYYY-MM-DD HH:mm UTC". */
export function formatUtc(epochSeconds: number): string {
  const iso = new Date(epochSeconds * 1000).toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

/** Unique symbols in the order the API returned them (already sorted). */
export function uniqueSymbols(series: SeriesSummary[]): string[] {
  const seen = new Set<string>();
  const symbols: string[] = [];
  for (const entry of series) {
    if (!seen.has(entry.symbol)) {
      seen.add(entry.symbol);
      symbols.push(entry.symbol);
    }
  }
  return symbols;
}

/** Intervals available for one symbol, in the order the API returned them. */
export function intervalsForSymbol(series: SeriesSummary[], symbol: string): string[] {
  return series.filter((entry) => entry.symbol === symbol).map((entry) => entry.interval);
}

/**
 * True when any series entry for `symbol` is sourced from a proxy feed
 * (Yahoo daily, Tier B) rather than the venue. The symbol <select> is plain
 * markup and can't carry the ProvenanceBadge's styling, so
 * symbolOptionLabel below adds a plain-text "(proxy)" marker instead —
 * provenance visible before a series is even selected, not only after.
 */
export function symbolHasProxyData(series: SeriesSummary[], symbol: string): boolean {
  return series.some((entry) => entry.symbol === symbol && entry.venue === 'yahoo');
}

/** "BTCUSDT · binance · crypto-complex"; the bare symbol when it isn't listed. */
export function symbolOptionLabel(series: SeriesSummary[], symbol: string): string {
  const entry = series.find((candidate) => candidate.symbol === symbol);
  if (!entry) {
    return symbol;
  }
  const venue = symbolHasProxyData(series, symbol) ? `${entry.venue} (proxy)` : entry.venue;
  return `${symbol} · ${venue} · ${entry.clusterId}`;
}

/**
 * Picks a valid (symbol, interval) pair out of a freshly-fetched series
 * list: keep the caller's current selection if it still exists, otherwise
 * prefer BTCUSDT/4h, otherwise fall back to whatever sorts first. Returns
 * empty strings when the list itself is empty (nothing to select — the
 * registry has no enabled series).
 */
export function resolveSelection(series: SeriesSummary[], current: Selection): Selection {
  const symbols = uniqueSymbols(series);
  if (symbols.length === 0) {
    return { symbol: '', interval: '' };
  }

  const symbol = symbols.includes(current.symbol)
    ? current.symbol
    : symbols.includes(DEFAULT_SYMBOL)
      ? DEFAULT_SYMBOL
      : symbols[0];

  const interval = resolveIntervalForSymbol(series, symbol, current.interval);

  return { symbol, interval };
}

/**
 * The part of the URL's request that the registry could not honour, as
 * "FOO 1d", or null when `shown` is what was asked for. A param the URL didn't
 * carry can't be missed.
 */
export function unmetRequest(requested: Partial<Selection>, shown: Selection): string | null {
  const given = [requested.symbol, requested.interval].filter((part) => part !== undefined);
  const met =
    (requested.symbol === undefined || requested.symbol === shown.symbol) &&
    (requested.interval === undefined || requested.interval === shown.interval);
  return met ? null : given.join(' ');
}

/**
 * Picks a valid interval for `symbol`: keeps `currentInterval` if it exists
 * for that symbol, otherwise prefers the default interval, otherwise falls
 * back to the first one available. Used both when the symbol select changes
 * directly and as part of resolveSelection above.
 */
export function resolveIntervalForSymbol(
  series: SeriesSummary[],
  symbol: string,
  currentInterval: string
): string {
  const intervals = intervalsForSymbol(series, symbol);
  if (intervals.includes(currentInterval)) {
    return currentInterval;
  }
  if (intervals.includes(DEFAULT_INTERVAL)) {
    return DEFAULT_INTERVAL;
  }
  return intervals[0] ?? '';
}
