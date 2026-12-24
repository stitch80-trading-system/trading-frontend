import { DB_ERROR_MESSAGES, DEMO_STACK_URL, type DbErrorCode } from '@/lib/dbErrors';

export function DatabaseUnavailable({ code }: { code: DbErrorCode }) {
  return (
    <p className="rounded border border-red-800 bg-red-950/40 px-3 py-2 text-sm text-red-300">
      {DB_ERROR_MESSAGES[code]}{' '}
      <a
        href={DEMO_STACK_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold underline underline-offset-2 hover:text-red-100"
      >
        Demo stack
      </a>
    </p>
  );
}
