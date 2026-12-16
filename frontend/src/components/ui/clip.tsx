'use client';
import { useEffect, useRef, useState } from 'react';
import { tr } from '@/lib/lang';

/**
 * A table value: as wide as its content needs (up to `className`'s limit, so a column is never squeezed to a word per line),
 * and only a few lines tall. A longer value gets a "show more" button that opens it in place.
 */
export function Clip({ children, className = 'w-max max-w-[20rem]' }: { children: React.ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el || open) return;
    const check = () => setLong(el.scrollHeight > el.clientHeight + 4);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, [children, open]);
  return (
    <div className={className}>
      <div ref={box} className={`break-words ${open ? '' : 'max-h-20 overflow-hidden'}`}>
        <div className="flow-root">{children}</div>
      </div>
      {(long || open) && (
        <button type="button" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }} className="mt-1 text-xs font-bold text-primary underline">
          {open ? tr('عرض أقل', 'Show less') : tr('عرض المزيد', 'Show more')}
        </button>
      )}
    </div>
  );
}
