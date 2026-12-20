'use client';
import { useI18n } from '@/lib/i18n';
import { ProIcon } from '@/components/site/pro-icon';
import { PublicService, amountUnit, amountValue, fmtAmount, tierRange } from '@/components/site/services-shared';

type Tier = PublicService['feeTiers'][number];

/** an amount as written by the admin ("11,075 ل.س"): the number big, the currency small beside it */
function Amount({ text, big = false }: { text: string; big?: boolean }) {
  const n = amountValue(text), unit = amountUnit(text);
  if (n === null) return <span className={big ? 'text-xl font-extrabold text-secondary' : 'text-sm font-bold text-secondary'}>{text}</span>;
  return (
    <span className="inline-flex items-baseline gap-1">
      <bdi dir="ltr" className={`font-extrabold tabular-nums text-secondary ${big ? 'text-2xl' : 'text-lg'}`}>{fmtAmount(n)}</bdi>
      {unit && <span className="text-xs font-semibold text-gray-500">{unit}</span>}
    </span>
  );
}

/** A titled block with the accent bar used by the other panels of the page. */
export function Section({ title, sub, icon, children, className = '' }: { title: string; sub?: string; icon?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl bg-white p-5 shadow-card ring-1 ring-line md:p-6 ${className}`}>
      <h2 className="flex items-center gap-2 text-lg font-extrabold text-secondary">
        {icon ? <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary"><ProIcon name={icon} size={18} /></span> : <span className="h-5 w-1.5 rounded-full bg-accent" aria-hidden="true" />}
        {title}
      </h2>
      {sub && <p className="mt-1 text-xs leading-6 text-gray-500">{sub}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/**
 * The price levels of a service (e.g. excellent / first / second grade ...) as one tile per level. A thin bar under each amount shows
 * how it compares with the highest level, so the levels read at a glance. `compact` is the smaller version used in the fees list.
 */
export function FeeTiers({ tiers, compact = false }: { tiers: Tier[]; compact?: boolean }) {
  const max = Math.max(...tiers.map((x) => amountValue(x.amount) ?? 0), 0);
  return (
    <ul className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${compact ? '7.5rem' : '9.5rem'}, 1fr))` }}>
      {tiers.map((x, i) => {
        const v = amountValue(x.amount);
        const pct = v !== null && max > 0 ? Math.max(6, Math.round((v / max) * 100)) : 0;
        return (
          <li key={`${i}-${x.label}`} className={`flex flex-col rounded-xl bg-primary/5 ring-1 ring-primary/10 ${compact ? 'px-3 py-2.5' : 'px-4 py-3.5'}`}>
            <span className="text-xs font-bold text-primary">{x.label}</span>
            <span className="mt-1"><Amount text={x.amount} big={!compact} /></span>
            {pct > 0 && tiers.length > 1 && <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-primary/10" aria-hidden="true"><span className="block h-full rounded-full bg-accent" style={{ width: `${pct}%` }} /></span>}
          </li>
        );
      })}
    </ul>
  );
}

/** The short price of a service for a card / row: "1,000 – 11,075 ل.س" + "by grade" when it has levels, the plain fee text otherwise, nothing when none is set. */
export function PriceTag({ s }: { s: Pick<PublicService, 'fee' | 'feeTiers'> }) {
  const { t } = useI18n();
  const range = s.feeTiers.length ? tierRange(s.feeTiers) : null;
  if (!range && !s.fee) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <span className="text-[11px] font-semibold text-gray-500">{t('svc.fee')}</span>
      <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        {range ? (
          <>
            <span className="inline-flex items-baseline gap-1">
              <bdi dir="ltr" className="text-lg font-extrabold tabular-nums text-secondary">{range.min === range.max ? fmtAmount(range.min) : `${fmtAmount(range.min)} – ${fmtAmount(range.max)}`}</bdi>
              {range.unit && <span className="text-xs font-semibold text-gray-500">{range.unit}</span>}
            </span>
            {range.min !== range.max && <span className="rounded-full bg-accent/20 px-2 py-0.5 text-[10px] font-bold text-secondary">{t('svc.byGrade')}</span>}
          </>
        ) : <Amount text={s.fee} />}
      </span>
    </div>
  );
}

/** The notes written under a service: a clear amber box with an alert icon. */
export function NoteBox({ notes, title }: { notes: string[]; title?: string }) {
  const { t } = useI18n();
  if (notes.length === 0) return null;
  return (
    <aside role="note" className="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900 md:p-5">
      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-amber-100 text-amber-700"><ProIcon name="alert" size={18} /></span>
      <div className="min-w-0">
        <h2 className="text-sm font-extrabold">{title ?? t('svc.notes')}</h2>
        {notes.length === 1 ? <p className="mt-1 text-sm leading-7">{notes[0]}</p> : <ul className="mt-1 list-disc space-y-1 ps-5 text-sm leading-7">{notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
      </div>
    </aside>
  );
}

/** the required documents as a checklist */
export function Checklist({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2.5">
      {items.map((x, i) => (
        <li key={i} className="flex items-start gap-2.5 text-sm leading-7 text-ink/80">
          <span className="mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700" aria-hidden="true"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7" /></svg></span>
          <span className="min-w-0 flex-1">{x}</span>
        </li>
      ))}
    </ul>
  );
}
