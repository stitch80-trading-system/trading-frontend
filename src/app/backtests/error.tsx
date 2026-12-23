'use client';

import { DatabaseUnavailable } from '@/components/DatabaseUnavailable';
import { isDbErrorCode } from '@/lib/dbErrors';

export default function BacktestsError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3 px-6 py-4">
      {isDbErrorCode(error.digest) ? (
        <DatabaseUnavailable code={error.digest} />
      ) : (
        <p className="rounded border border-red-800 bg-red-950/40 px-3 py-2 text-sm text-red-300">
          Error: the backtest results could not be read. {error.digest ? `(digest ${error.digest})` : error.message}
        </p>
      )}
      <button
        type="button"
        onClick={() => retry()}
        className="rounded border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800"
      >
        Try again
      </button>
    </div>
  );
}
