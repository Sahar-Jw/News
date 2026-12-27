'use client';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { inputCls } from '@/components/ui/ui';
import { joinRows, splitRows, type ListPart } from '@/lib/list-fields';

/**
 * A list typed item by item: one input per entry (or one per column, e.g. days | time) and a "+" button for the next one.
 * The stored value stays what it always was (one entry per line, columns separated by "|"), so nothing changes in the database.
 * Enter adds an entry below; pasting several lines creates several entries.
 * Never wrap it in a <label> (use `<Field plain>`).
 */
export function ListField({ value, onChange, dir, parts, label, disabled = false, maxLength = 20000 }: {
  value: string; onChange: (v: string) => void; dir?: 'rtl' | 'ltr'; parts?: ListPart[]; label?: string; disabled?: boolean; maxLength?: number;
}) {
  const ar = useI18n().lang === 'ar';
  const count = parts?.length || 1;
  const [rows, setRows] = useState(() => splitRows(value, count));
  const sent = useRef(value);
  // the value was replaced from outside (loaded, discarded, another record): start over from it
  useEffect(() => {
    if (value !== sent.current) { sent.current = value; setRows(splitRows(value, count)); }
  }, [value, count]);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const focusRow = useRef<number | null>(null);
  useEffect(() => { if (focusRow.current !== null) { inputs.current[focusRow.current]?.focus(); focusRow.current = null; } });

  const commit = (next: string[][]) => {
    const out = joinRows(next);
    if (out.length > maxLength && out.length > sent.current.length) return;
    sent.current = out;
    setRows(next);
    onChange(out);
  };
  const blank = () => Array<string>(count).fill('');
  const add = (at: number) => { const next = [...rows]; next.splice(at, 0, blank()); focusRow.current = at; commit(next); };
  const set = (i: number, p: number, v: string) => commit(rows.map((r, j) => (j === i ? r.map((x, k) => (k === p ? v : x)) : r)));
  const move = (i: number, to: number) => { const next = [...rows]; [next[i], next[to]] = [next[to], next[i]]; commit(next); };
  const paste = (e: React.ClipboardEvent<HTMLInputElement>, i: number) => {
    const text = e.clipboardData.getData('text');
    if (!/\n/.test(text.trim())) return;
    e.preventDefault();
    const added = splitRows(text, count);
    const empty = rows[i].every((x) => !x.trim());
    const next = [...rows];
    next.splice(empty ? i : i + 1, empty ? 1 : 0, ...added);
    commit(next);
  };
  const btn = 'grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line text-sm text-gray-500 transition disabled:opacity-30';

  return (
    <div className="space-y-2">
      {rows.map((row, i) => (
        <div key={i} className="flex items-start gap-2">
          <span className="mt-1.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-white">{i + 1}</span>
          <div className={`grid min-w-0 flex-1 gap-2 ${count === 2 ? 'sm:grid-cols-2' : count > 2 ? 'sm:grid-cols-2 lg:grid-cols-4' : ''}`}>
            {row.map((cell, p) => (
              <input
                key={p}
                ref={p === 0 ? (el) => { inputs.current[i] = el; } : undefined}
                dir={parts?.[p]?.ltr ? 'ltr' : dir}
                disabled={disabled}
                className={inputCls}
                value={cell}
                placeholder={parts ? (ar ? parts[p].ar : parts[p].en) : undefined}
                aria-label={`${label ? `${label} ` : ''}${i + 1}${parts ? ` - ${ar ? parts[p].ar : parts[p].en}` : ''}`}
                onChange={(e) => set(i, p, e.target.value)}
                onPaste={(e) => paste(e, i)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(i + 1); } }}
              />
            ))}
          </div>
          {!disabled && (
            <div className="mt-1 flex shrink-0 gap-1">
              <button type="button" className={`${btn} hover:border-primary hover:text-primary`} disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={ar ? 'تحريك للأعلى' : 'Move up'}>↑</button>
              <button type="button" className={`${btn} hover:border-red-400 hover:text-red-600`} disabled={rows.length === 1 && row.every((x) => !x)} onClick={() => commit(rows.length === 1 ? [blank()] : rows.filter((_, j) => j !== i))} aria-label={ar ? 'حذف' : 'Remove'}>✕</button>
            </div>
          )}
        </div>
      ))}
      {!disabled && (
        <button type="button" onClick={() => add(rows.length)} className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-white px-4 py-1.5 text-sm font-bold text-primary transition hover:bg-primary/10">
          ＋ {ar ? 'إضافة' : 'Add'}
        </button>
      )}
    </div>
  );
}
