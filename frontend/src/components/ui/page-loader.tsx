/** `delay` (ms): the loader stays invisible this long, so a page / data that arrives quickly never flashes a spinner. */
function Loader({ label, className, delay = 0 }: { label?: string; className: string; delay?: number }) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 ${className}${delay ? ' late-in' : ''}`}
      style={delay ? ({ '--late': `${delay}ms` } as React.CSSProperties) : undefined}
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label}
    >
      <span className="h-10 w-10 animate-spin rounded-full border-4 border-primary/15 border-t-primary" aria-hidden="true" />
      {label && <span className="text-sm font-medium text-gray-600">{label}</span>}
    </div>
  );
}

/** Inline loader for page content that is waiting for data. */
export function PageLoader({ label }: { label?: string }) {
  return <Loader label={label} className="min-h-[50vh] w-full" delay={400} />;
}
