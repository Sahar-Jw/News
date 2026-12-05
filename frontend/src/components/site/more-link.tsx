import Link from 'next/link';

/**
 * The "all news / all events / all photos …" link under a section: a rounded outline pill with an arrow that nudges on hover.
 * One component so every such link looks the same. `align` only matters when the parent is not already centering it.
 */
export function MoreLink({ href, children, className = '' }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={`group/more inline-flex items-center gap-2 rounded-full border border-primary/30 bg-white px-5 py-2 text-sm font-bold text-primary shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-primary hover:bg-primary hover:text-white hover:shadow-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${className}`}
    >
      <span>{children}</span>
      {/* the arrow points the reading direction: right in English, left in Arabic */}
      <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 transition-transform duration-200 group-hover/more:translate-x-0.5 rtl:rotate-180 rtl:group-hover/more:-translate-x-0.5">
        <path d="M3 8h10" /><path d="m9 4 4 4-4 4" />
      </svg>
    </Link>
  );
}
