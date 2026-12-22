import { classifyPf, type WindowStats } from '@/lib/backtests/stats';

export const DASH = '—';

export function fmtPf(v: number | null): string {
  return v === null ? DASH : v.toFixed(2);
}

/** A 0..1 share as a percentage. */
export function fmtShare(v: number | null): string {
  return v === null ? DASH : `${(v * 100).toFixed(1)}%`;
}

/** A value that is already in percent, as metrics stores returns and drawdowns. */
export function fmtPct(v: number | null): string {
  return v === null ? DASH : `${v.toFixed(1)}%`;
}

export const TABLE_WRAPPER = 'max-h-[70vh] overflow-auto rounded border border-slate-800';
export const TABLE = 'w-full border-collapse text-sm tabular-nums';
export const TH =
  'sticky top-0 z-10 whitespace-nowrap border-b border-slate-700 bg-slate-900 px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-slate-400';
export const TH_NUM = `${TH} text-right`;
export const TD = 'whitespace-nowrap border-b border-slate-800/70 px-3 py-1.5 align-top';
export const TD_NUM = `${TD} text-right`;
export const ROW_HEADER = `${TD} text-left font-medium`;
export const LINK = 'text-sky-400 underline-offset-2 hover:underline';
export const SELECT = 'rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm text-slate-100';
export const BUTTON = 'rounded bg-sky-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-sky-500';
export const FIELD_LABEL = 'text-xs uppercase tracking-wide text-slate-500';

/** Greys the figures beside a PF that is noise; they rest on the same few trades. */
export function noiseTone(stats: WindowStats | null): string {
  return classifyPf(stats) === 'noise' ? 'text-slate-500' : '';
}
