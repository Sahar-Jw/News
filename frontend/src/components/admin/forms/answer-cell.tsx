

/** one answer in a table cell, drawn by the type of its question: links open, long text wraps (a few lines), nothing is silently cut to a file name */
export function AnswerCell({ f, v }: { f: { type: string }; v: string }) {
  if (!v) return <>—</>;
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  const link = 'block max-w-[14rem] truncate text-primary underline';
  if (f.type === 'url' && /^https?:\/\//i.test(v)) return <a href={v} target="_blank" rel="noopener noreferrer" dir="ltr" title={v} onClick={stop} className={link}>{v}</a>;
  if (f.type === 'email') return <a href={`mailto:${v}`} dir="ltr" title={v} onClick={stop} className={link}>{v}</a>;
  if (f.type === 'phone') return <a href={`tel:${v}`} dir="ltr" title={v} onClick={stop} className={link}>{v}</a>;
  return <span className="block whitespace-pre-line break-words" dir={['number', 'date'].includes(f.type) ? 'ltr' : undefined} title={v}>{v}</span>;
}
