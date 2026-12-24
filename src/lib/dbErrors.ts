/**
 * Tells "the database cannot be reached" and "the database rejected the
 * settings" apart from every other failure, so the UI can say what to do. Imported by client components too: keep
 * it free of server-only imports.
 */

export const DB_UNAVAILABLE_CODE = 'database_unavailable';
export const DB_MISCONFIGURED_CODE = 'database_misconfigured';

export type DbErrorCode = typeof DB_UNAVAILABLE_CODE | typeof DB_MISCONFIGURED_CODE;

export const DB_ERROR_MESSAGES: Record<DbErrorCode, string> = {
  [DB_UNAVAILABLE_CODE]:
    'No database connection. This viewer needs the TimescaleDB instance from the devops repo; the quickest way is the demo stack.',
  [DB_MISCONFIGURED_CODE]: 'The database rejected the connection settings. Check DATABASE_URL.',
};
export const DEMO_STACK_URL = 'https://github.com/stitch80-trading-system/devops/tree/develop/demo';

export class DatabaseNotConfiguredError extends Error {}

// Socket and DNS errors from Node, then the Postgres SQLSTATEs for a server
// that is shutting down or not yet accepting connections.
const CONNECTION_ERROR_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ENOTFOUND',
  'EAI_AGAIN',
  '57P01',
  '57P02',
  '57P03',
]);
// pg and pg-pool raise these without a code.
const CONNECTION_ERROR_MESSAGE =
  /connection timeout|timeout expired|timeout exceeded when trying to connect|connection terminated unexpectedly/i;
// Postgres SQLSTATEs: invalid password, invalid authorization, no such database.
const CONFIGURATION_ERROR_CODES = new Set(['28P01', '28000', '3D000']);

export function isDbErrorCode(value: unknown): value is DbErrorCode {
  return value === DB_UNAVAILABLE_CODE || value === DB_MISCONFIGURED_CODE;
}

/** The code for a database failure the UI has wording for, null for anything else. */
export function classifyDbError(err: unknown): DbErrorCode | null {
  if (err instanceof DatabaseNotConfiguredError) return DB_UNAVAILABLE_CODE;
  if (!(err instanceof Error)) return null;
  const { code } = err as { code?: unknown };
  if (typeof code === 'string') {
    if (CONNECTION_ERROR_CODES.has(code)) return DB_UNAVAILABLE_CODE;
    if (CONFIGURATION_ERROR_CODES.has(code)) return DB_MISCONFIGURED_CODE;
  }
  return CONNECTION_ERROR_MESSAGE.test(err.message) ? DB_UNAVAILABLE_CODE : null;
}

/** The body and status an API route answers with. Never carries the error's own text. */
export function toApiError(err: unknown): { status: number; body: { error: string; code: string } } {
  const code = classifyDbError(err);
  if (code) {
    return { status: 503, body: { error: DB_ERROR_MESSAGES[code], code } };
  }
  return { status: 500, body: { error: 'Internal server error', code: 'internal_error' } };
}

/**
 * For server components. A production error boundary receives only the
 * error's `digest`, and Next keeps one that is already set, so that is where
 * the code travels. Always rethrows.
 */
export function rethrowForBoundary(err: unknown): never {
  const code = classifyDbError(err);
  if (code) {
    (err as { digest?: string }).digest = code;
  }
  throw err;
}
