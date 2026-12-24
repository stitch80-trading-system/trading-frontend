export const WARNING_TEXT = 'Example project. Not for real trading and not financial advice.';
export const WARNING_URL = 'https://github.com/stitch80-trading-system/docs/blob/main/case-study-ema-wave-stop.md';

/**
 * The site-wide notice, rendered by the root layout above every page. Not
 * dismissible, so no client JS. `shrink-0` keeps it whole inside the body's
 * flex column; pages take the height that is left.
 */
export function WarningBanner() {
  return (
    <div
      role="note"
      aria-label="Project warning"
      className="shrink-0 border-b border-amber-800 bg-amber-950 px-6 py-1 text-center text-xs text-amber-200"
    >
      {WARNING_TEXT}{' '}
      <a
        href={WARNING_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold underline underline-offset-2 hover:text-amber-100"
      >
        Why
      </a>
    </div>
  );
}
