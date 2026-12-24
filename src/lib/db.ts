import pg from 'pg';
import { DatabaseNotConfiguredError } from './dbErrors';

// numeric (OID 1700) comes back from node-postgres as a string by default, to
// avoid silent precision loss for values too large for a float64. Our price
// and volume columns don't need that headroom, and the chart library needs
// numbers — parse eagerly here so no caller downstream can forget and ship a
// stringified number (or a NaN after a naive +value) to the chart.
pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v))); // numeric -> float64
// int8 (OID 20) is returned as a string for the same reason (safe integer
// range). Row/bar counts here never approach it.
pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v))); // int8 -> number

declare global {
  var __dbPool: pg.Pool | undefined;
}

function createPool(): pg.Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new DatabaseNotConfiguredError(
      'DATABASE_URL is not set. Copy .env.example to .env.local and fill in the real password.'
    );
  }
  // JIT off: it was 12.8 s of a 13.3 s query. statement_timeout because this
  // database has crashed on heavy queries, so a runaway one gets cancelled.
  // connectionTimeoutMillis so an unreachable host fails in seconds rather than
  // after the OS TCP timeout.
  return new pg.Pool({
    connectionString,
    connectionTimeoutMillis: 5000,
    options: '-c statement_timeout=5000 -c jit=off',
  });
}

/**
 * Module-level Pool singleton. Next.js hot-reloads route modules on every
 * save in dev, which would otherwise re-run this file and leak a new Pool
 * (and a new set of TCP connections to Postgres) on each change. Stashing it
 * on `globalThis` survives the reload since globalThis outlives the module
 * cache.
 */
export function getPool(): pg.Pool {
  if (!globalThis.__dbPool) {
    globalThis.__dbPool = createPool();
  }
  return globalThis.__dbPool;
}
