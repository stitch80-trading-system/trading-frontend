import type { DataSource } from '@/lib/types';
import { getProvenanceBadgeState } from './provenance';

interface ProvenanceBadgeProps {
  dataSource: DataSource;
}

/**
 * Renders for every series, never only for proxy — see getProvenanceBadgeState
 * for why absence-as-safety-hole matters here. Venue gets a calm badge;
 * proxy, unknown, and mixed all get the same warning treatment as the
 * quality panel (mixed loudest, in red), so a bug that fails to compute or
 * forward `data_source` can never make a non-venue series look like venue.
 */
export function ProvenanceBadge({ dataSource }: ProvenanceBadgeProps) {
  const state = getProvenanceBadgeState(dataSource);

  return (
    <span
      className={`inline-flex w-fit items-center rounded border px-3 py-1.5 text-xs font-medium ${state.className}`}
    >
      {state.label}
    </span>
  );
}
