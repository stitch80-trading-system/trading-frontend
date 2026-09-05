/**
 * Whitelist of query-able tables. `source` arrives on every API request as a
 * user-supplied query param; it must NEVER be interpolated into SQL directly.
 * Routes look the param up in this map and reject anything that isn't a key
 * with HTTP 400 — only the resulting table name (one of the two literal
 * strings below) ever reaches a query string.
 */
export const SOURCES = {
  live: 'enriched_klines',
  backtest: 'enriched_klines_backtest',
} as const;

export type Source = keyof typeof SOURCES;

/** Type guard: is this arbitrary string a valid source key? */
export function isValidSource(value: string): value is Source {
  return Object.prototype.hasOwnProperty.call(SOURCES, value);
}
