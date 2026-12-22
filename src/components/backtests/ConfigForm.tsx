import Link from 'next/link';
import {
  ENTRY_TOGGLES,
  FILTER_KEYS,
  filterKey,
  STOP_STRATEGIES,
  VARIANTS,
  type Scope,
  type StrategyConfig,
} from '@/lib/backtests/config';
import { BUTTON, FIELD_LABEL, LINK, SELECT } from './format';

interface Field {
  name: string;
  label: string;
  value: string;
  options: readonly (readonly [string, string])[];
}

const same = (values: readonly string[]) => values.map((v) => [v, v] as const);

export function ConfigForm({ runId, config, scope }: { runId: number; config: StrategyConfig; scope: Scope }) {
  const fields: Field[] = [
    { name: 'variant', label: 'Exit variant', value: config.variant, options: same(VARIANTS) },
    { name: 'stop', label: 'Stop strategy', value: config.stopStrategy, options: same(STOP_STRATEGIES) },
    { name: 'filter', label: 'Regime filter', value: filterKey(config), options: same(FILTER_KEYS) },
    { name: 'toggles', label: 'Entry toggles', value: config.entryToggles, options: same(ENTRY_TOGGLES) },
    { name: 'interval', label: 'Interval', value: scope.interval, options: same(['all', '1d', '4h']) },
    { name: 'tier', label: 'Evidence tier', value: scope.tier, options: same(['all', 'A', 'B', 'C']) },
    {
      name: 'eligible',
      label: 'Series',
      value: scope.eligible,
      options: [
        ['yes', 'capital-eligible only'],
        ['all', 'all'],
      ],
    },
  ];
  const reset = new URLSearchParams({ run: String(runId), ...scope });

  return (
    // Keyed so a soft navigation (the reset link) rebuilds the selects with the new defaults.
    <form
      key={fields.map((f) => f.value).join('|')}
      method="get"
      action="/backtests"
      className="flex flex-wrap items-end gap-4"
    >
      <input type="hidden" name="run" value={runId} />
      {fields.map((field) => (
        <label key={field.name} className="flex flex-col gap-1">
          <span className={FIELD_LABEL}>{field.label}</span>
          <select name={field.name} defaultValue={field.value} className={SELECT}>
            {field.options.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      ))}
      <button type="submit" className={BUTTON}>
        Apply
      </button>
      <Link href={`/backtests?${reset}`} className={`${LINK} py-1.5 text-sm`}>
        Shipped configuration
      </Link>
    </form>
  );
}
