import { SiteNav } from '@/components/SiteNav';

export function PageShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen w-full min-w-0 flex-col bg-[#0a0e14] text-slate-100">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 px-6 py-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
          <p className="text-sm text-slate-400">{subtitle}</p>
        </div>
        <SiteNav active="backtests" />
      </header>
      <main className="flex min-w-0 flex-col gap-6 px-6 py-4">{children}</main>
    </div>
  );
}
