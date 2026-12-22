import { GATE_PROFIT_FACTOR, MAX_SERIES_GROSS_PROFIT_SHARE, MIN_TRADES } from '@/lib/backtests/stats';

export function ReadingRules() {
  return (
    <section className="rounded border border-slate-800 bg-slate-900/40 px-4 py-3 text-sm text-slate-300">
      <h2 className="font-semibold text-slate-100">How to read these numbers</h2>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        <li>
          The test window is the result. Train is shown beside it, dimmed. The full window contains the training period,
          so it is used only to attribute results to signal types.
        </li>
        <li>
          Fewer than {MIN_TRADES} trades is noise: it is greyed and tagged. In the ranked tables (instruments, and
          configurations on a series) it sits below every result with {MIN_TRADES} or more, ordered by trade count and
          never by PF. The selection table is ordered by level and signal types by name.
        </li>
        <li>
          A test PF of {GATE_PROFIT_FACTOR} or more is highlighted only with {MIN_TRADES} or more trades and, for a pool
          of several series, only when it passes concentration.
        </li>
        <li>
          A pooled PF names its top series. Concentration is a breach when one series holds more than{' '}
          {MAX_SERIES_GROSS_PROFIT_SHARE.toFixed(2)} of gross profit, and n/a when too few series are in scope.
        </li>
        <li>&quot;no trades&quot; means the window had none. &quot;no losses&quot; means there was no losing trade to divide by.</li>
        <li>Entry toggles: E = EMA21 confluence, M = ribbon midpoint, R = reversal candle, V = volume confirmation.</li>
      </ul>
    </section>
  );
}
