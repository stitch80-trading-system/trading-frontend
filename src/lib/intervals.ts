const UNIT_SECONDS: Record<string, number> = {
  m: 60,
  h: 3600,
  d: 86400,
  w: 604800,
};

const INTERVAL_PATTERN = /^(\d+)(m|h|d|w)$/;

/**
 * Parses an interval string like "4h" or "1d" into its length in seconds.
 * Returns null for anything unparseable; callers should treat that as "gap
 * analysis not available" rather than throwing.
 */
export function intervalToSeconds(interval: string): number | null {
  const match = INTERVAL_PATTERN.exec(interval);
  if (!match) {
    return null;
  }

  const [, amountText, unit] = match;
  const amount = Number(amountText);
  if (!Number.isFinite(amount) || amount <= 0) {
    return null;
  }

  return amount * UNIT_SECONDS[unit];
}
