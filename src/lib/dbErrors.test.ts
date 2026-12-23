import { createServer, type AddressInfo, type Socket } from 'node:net';
import pg from 'pg';
import { describe, expect, it } from 'vitest';
import {
  classifyDbError,
  DatabaseNotConfiguredError,
  DB_ERROR_MESSAGES,
  DB_MISCONFIGURED_CODE,
  DB_UNAVAILABLE_CODE,
  rethrowForBoundary,
  toApiError,
} from './dbErrors';

const withCode = (code: string, message = 'boom') => Object.assign(new Error(message), { code });

describe('classifyDbError', () => {
  it('recognises a missing DATABASE_URL and connection failures', () => {
    for (const err of [
      new DatabaseNotConfiguredError('DATABASE_URL is not set.'),
      withCode('ECONNREFUSED'),
      withCode('ETIMEDOUT'),
      withCode('57P03'),
      new Error('Connection terminated due to connection timeout'),
      new Error('timeout exceeded when trying to connect'),
    ]) {
      expect(classifyDbError(err)).toBe(DB_UNAVAILABLE_CODE);
    }
  });

  // A local socket that accepts and never answers, so the error is the one the
  // installed pg really raises rather than a copy of its wording.
  it('recognises the error pg raises when connectionTimeoutMillis expires', async () => {
    const sockets: Socket[] = [];
    const server = createServer((socket) => sockets.push(socket));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    const pool = new pg.Pool({ host: '127.0.0.1', port, connectionTimeoutMillis: 100 });
    try {
      const err = await pool.query('SELECT 1').then(
        () => null,
        (reason: unknown) => reason
      );
      expect(err).toBeInstanceOf(Error);
      expect(classifyDbError(err)).toBe(DB_UNAVAILABLE_CODE);
    } finally {
      await pool.end();
      sockets.forEach((socket) => socket.destroy());
      server.close();
    }
  });

  it('recognises rejected connection settings', () => {
    for (const code of ['28P01', '28000', '3D000']) {
      expect(classifyDbError(withCode(code))).toBe(DB_MISCONFIGURED_CODE);
    }
  });

  it('leaves other failures alone', () => {
    expect(classifyDbError(withCode('42P01', 'relation "active_universe" does not exist'))).toBeNull();
    expect(classifyDbError(withCode('57014', 'canceling statement due to statement timeout'))).toBeNull();
    expect(classifyDbError('ECONNREFUSED')).toBeNull();
  });
});

describe('toApiError', () => {
  it('answers 503 with a stable code, without the original message', () => {
    const { status, body } = toApiError(withCode('ECONNREFUSED', 'connect ECONNREFUSED postgresql://u:p@host/db'));
    expect(status).toBe(503);
    expect(body.code).toBe(DB_UNAVAILABLE_CODE);
    expect(JSON.stringify(body)).not.toContain('postgresql://');
  });

  it('answers 503 with its own code and message for rejected settings', () => {
    expect(toApiError(withCode('28P01', 'password authentication failed for user "u"'))).toEqual({
      status: 503,
      body: { error: DB_ERROR_MESSAGES[DB_MISCONFIGURED_CODE], code: DB_MISCONFIGURED_CODE },
    });
  });

  it('answers 500 for anything else, without the original message', () => {
    expect(toApiError(new Error('secret detail'))).toEqual({
      status: 500,
      body: { error: 'Internal server error', code: 'internal_error' },
    });
  });
});

describe('rethrowForBoundary', () => {
  it('marks a connection error and rethrows it', () => {
    const err = withCode('ECONNREFUSED');
    expect(() => rethrowForBoundary(err)).toThrow(err);
    expect(err).toHaveProperty('digest', DB_UNAVAILABLE_CODE);
  });

  it('rethrows other errors unmarked', () => {
    const err = new Error('other');
    expect(() => rethrowForBoundary(err)).toThrow(err);
    expect(err).not.toHaveProperty('digest');
  });
});
