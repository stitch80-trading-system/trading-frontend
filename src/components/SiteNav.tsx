import Link from 'next/link';

const LINKS = [
  { id: 'charts', href: '/charts', label: 'Charts' },
  { id: 'backtests', href: '/backtests', label: 'Backtests' },
] as const;

export function SiteNav({ active }: { active: 'charts' | 'backtests' }) {
  return (
    <nav className="flex gap-4 text-sm font-medium">
      {LINKS.map((link) => (
        <Link
          key={link.id}
          href={link.href}
          aria-current={active === link.id ? 'page' : undefined}
          className={active === link.id ? 'text-sky-400' : 'text-slate-400 hover:text-slate-200'}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
