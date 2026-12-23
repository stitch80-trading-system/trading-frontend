import Link from 'next/link';

/** Replaces the built-in page, which is a full viewport tall and so scrolls under the warning banner. */
export default function NotFound() {
  return (
    <div className="flex grow flex-col items-center justify-center gap-3 px-6 py-4">
      <h1 className="text-lg font-semibold tracking-tight">404: page not found</h1>
      <Link href="/charts" className="text-sm text-sky-400 hover:text-sky-300">
        Back to charts
      </Link>
    </div>
  );
}
