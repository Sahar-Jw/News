'use client';
import { useEffect, useRef, useState } from 'react';

/** A box as tall as what is inside it right now; when the content changes (the next slide) the height glides instead of jumping. */
export function AutoHeight({ children }: { children: React.ReactNode }) {
  const inner = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number>();
  useEffect(() => {
    const el = inner.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setHeight(el.offsetHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <div style={{ height }} className="overflow-hidden transition-[height] duration-500 ease-out motion-reduce:transition-none">
      <div ref={inner} className="flow-root">{children}</div>
    </div>
  );
}
