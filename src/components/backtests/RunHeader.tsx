import type { RunSummary } from '@/lib/backtests/queries';
import { BUTTON, DASH, FIELD_LABEL, SELECT } from './format';

export function RunHeader({ run, runs }: { run: RunSummary; runs: RunSummary[] }) {
  const facts = [
    ['Run', run.runUid],
    ['Started', run.startedAt],
    ['Train / test split', run.splitDate ?? DASH],
    ['Code versions', run.gitSha ?? DASH],
    ['Universe version', run.universeVersionId ?? 'not recorded (active version used)'],
    ['Registry store', run.registryStore],
  ];

  return (
    <section className="flex flex-wrap items-end gap-6 rounded border border-slate-800 bg-slate-900/40 px-4 py-3">
      <form method="get" action="/backtests" className="flex items-end gap-2" key={run.id}>
        <label className="flex flex-col gap-1">
          <span className={FIELD_LABEL}>Backtest run</span>
          <select name="run" defaultValue={run.id} className={SELECT}>
            {runs.map((r) => (
              <option key={r.id} value={r.id}>
                {r.runUid}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={BUTTON}>
          Open
        </button>
      </form>
      <dl className="flex flex-wrap gap-6">
        {facts.map(([label, value]) => (
          <div key={label} className="flex flex-col gap-1">
            <dt className={FIELD_LABEL}>{label}</dt>
            <dd className="text-sm text-slate-200">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
