import { MAX_SERIES_GROSS_PROFIT_SHARE, type ConcentrationStatus } from '@/lib/backtests/stats';

const STATUS: Record<ConcentrationStatus, { label: string; className: string }> = {
  pass: { label: 'pass', className: 'border-emerald-800 text-emerald-300' },
  breach: { label: 'breach', className: 'border-red-800 text-red-300' },
  not_applicable: { label: 'n/a', className: 'border-slate-700 text-slate-400' },
};

export function ConcentrationBadge({ status }: { status: ConcentrationStatus }) {
  const { label, className } = STATUS[status];
  return (
    <span
      className={`inline-block rounded border px-1.5 text-xs font-medium ${className}`}
      title={`Top series share of gross profit, limit ${MAX_SERIES_GROSS_PROFIT_SHARE.toFixed(2)}`}
    >
      {label}
    </span>
  );
}
