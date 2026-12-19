'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ApiError, api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { Field, FilePicker, inputCls } from '@/components/ui/ui';
import { Reveal } from './motion';
import { FieldDef, FieldOption, PublicForm, fieldProblem, isShown } from './dynamic-form';
import { NEWSLETTER_TOPIC_KEYS, NewsletterTopics } from './newsletter-topics';
import { PhoneField, buildPhone, phoneOk, phoneMessage } from './whatsapp-field';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ACCEPT: Record<string, string> = { image: '.jpg,.jpeg,.png,.webp', pdf: '.pdf', doc: '.doc,.docx,.pdf' };
const NEWSLETTER_FORM_SLUG = 'newsletter-subscribe';

/**
 * Newsletter subscription form (home page section and /subscribe page).
 * Loads its inputs from Form Settings (`newsletter-subscribe`) so inputs can be edited, deleted, reordered or added from the dashboard.
 * Keeps the compact inline layout, international WhatsApp phone picker, and topic picker (shown on /subscribe, all topics by default on home).
 * Falls back cleanly to /public/subscribe while loading or if the form migration has not been run yet.
 */
export function SubscribeSection({ showTopics = false }: { showTopics?: boolean } = {}) {
  const { t, lang, href } = useI18n();
  const L = (ar: string, en?: string | null) => (lang === 'en' && en ? en : ar);
  const [form, setForm] = useState<PublicForm | null>(null);
  const [values, setValues] = useState<Record<string, any>>({});
  const [files, setFiles] = useState<Record<string, File[]>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [msg, setMsg] = useState('');
  const [topics, setTopics] = useState<string[]>([...NEWSLETTER_TOPIC_KEYS]);
  const [pCode, setPCode] = useState('SY');
  const [pLocal, setPLocal] = useState('');
  const [phoneBad, setPhoneBad] = useState(false);

  useEffect(() => {
    let active = true;
    api<PublicForm>(`/public/forms/${NEWSLETTER_FORM_SLUG}`, { cache: 'no-store', quiet: true })
      .then((f) => {
        if (!active) return;
        setForm(f);
        const topicsField = f.fields.find((x) => x.key === 'topics' && x.type === 'multiselect');
        if (topicsField?.options?.length) {
          const validDefaults = topicsField.options.map((o) => o.value).filter((v) => (NEWSLETTER_TOPIC_KEYS as readonly string[]).includes(v));
          const initial = validDefaults.length ? validDefaults : topicsField.options.map((o) => o.value);
          setTopics(initial);
          setValues((prev) => ({ ...prev, topics: prev.topics ?? initial }));
        }
      })
      .catch(() => undefined); // Keep the built-in subscribe form working if unavailable / before migration
    return () => { active = false; };
  }, []);

  const setVal = (k: string, x: any) => {
    setValues((prev) => ({ ...prev, [k]: x }));
    setFieldErrors((prev) => ({ ...prev, [k]: '' }));
    if (state !== 'busy') setState('idle');
  };

  const resetAfterSubmit = (nextTopics?: string[]) => {
    setEmail('');
    setPLocal('');
    setPhoneBad(false);
    setValues(nextTopics ? { topics: nextTopics } : {});
    setFiles({});
    setFieldErrors({});
    setConsent(false);
    if (nextTopics) setTopics(nextTopics);
  };

  const submitLegacy = async () => {
    const v = email.trim();
    if (!EMAIL_RE.test(v) || v.length > 190) { setState('error'); setMsg(t('sub.invalid')); return; }
    if (showTopics && topics.length === 0) { setState('error'); setMsg(t('sub.noneChosen')); return; }
    const phone = buildPhone(pCode, pLocal);
    if (!phoneOk(phone)) { setPhoneBad(true); setState('error'); setMsg(phoneMessage(phone, lang === 'ar' ? 'ar' : 'en') || t('sub.phoneInvalid')); return; }
    setState('busy');
    try {
      const r = await api<{ message: string }>('/public/subscribe', { method: 'POST', body: { email: v, lang, topics: showTopics ? topics : [...NEWSLETTER_TOPIC_KEYS], ...(phone ? { phone } : {}) } });
      setState('done'); setMsg(r.message); resetAfterSubmit([...NEWSLETTER_TOPIC_KEYS]);
    } catch (err: any) {
      setState('error'); setMsg(err.message);
    }
  };

  const submitDynamic = async (fDef: PublicForm) => {
    const data: Record<string, any> = {};
    const errs: Record<string, string> = {};
    const emailField = fDef.fields.find((f) => f.key === 'email' && f.type === 'email');
    const phoneField = fDef.fields.find((f) => f.key === 'phone' && f.type === 'phone');
    const topicsField = fDef.fields.find((f) => f.key === 'topics' && f.type === 'multiselect');
    const fullPhone = buildPhone(pCode, pLocal);

    const draft: Record<string, any> = { ...values };
    if (emailField) draft.email = email.trim();
    if (phoneField) draft.phone = fullPhone;
    if (topicsField) {
      const validOpts = (topicsField.options ?? []).map((o) => o.value);
      const selected = showTopics || topicsField.required ? topics.filter((x) => validOpts.includes(x)) : validOpts.filter((x) => (NEWSLETTER_TOPIC_KEYS as readonly string[]).includes(x));
      draft.topics = selected;
    }

    for (const f of fDef.fields) {
      if (f.type === 'heading' || f.type === 'note' || !isShown(f, draft)) continue;
      if (f.key === 'phone' && f.type === 'phone') {
        if (f.required && !fullPhone) errs.phone = L('هذا الحقل مطلوب', 'This field is required');
        else if (!phoneOk(fullPhone)) errs.phone = phoneMessage(fullPhone, lang === 'ar' ? 'ar' : 'en') || t('sub.phoneInvalid');
        else if (fullPhone) data.phone = fullPhone;
        continue;
      }
      if (f.key === 'topics' && f.type === 'multiselect' && !showTopics && !f.required) {
        if (Array.isArray(draft.topics) && draft.topics.length) data.topics = draft.topics;
        continue;
      }
      const prob = fieldProblem(f, draft[f.key], files[f.key], L);
      if (prob) { errs[f.key] = prob; continue; }
      if (f.type !== 'file' && draft[f.key] !== undefined && draft[f.key] !== '') data[f.key] = draft[f.key];
    }
    if (fDef.requireConsent && !consent) errs._consent = L('يجب الموافقة على سياسة الخصوصية للمتابعة', 'You must agree to the privacy policy to continue');

    if (Object.keys(errs).length) {
      setFieldErrors(errs);
      setPhoneBad(!!errs.phone);
      setState('error');
      setMsg(errs.email && Object.keys(errs).length === 1 ? errs.email : errs.phone && Object.keys(errs).length === 1 ? errs.phone : L('راجع الحقول المحددة باللون الأحمر ثم أعد الإرسال', 'Please fix the highlighted fields and send again'));
      return;
    }

    setState('busy');
    setFieldErrors({});
    try {
      const fd = new FormData();
      fd.set('data', JSON.stringify(data));
      fd.set('consent', String(consent));
      fd.set('lang', lang);
      fd.set('website', website);
      for (const f of fDef.fields) if (f.type === 'file' && isShown(f, draft)) for (const file of files[f.key] ?? []) fd.append(`f_${f.key}`, file);
      const r = await api<{ message: string }>(`/public/forms/${NEWSLETTER_FORM_SLUG}/submit`, { method: 'POST', form: fd });
      const defaultTopics = topicsField?.options?.length ? topicsField.options.map((o) => o.value).filter((v) => (NEWSLETTER_TOPIC_KEYS as readonly string[]).includes(v)) : [...NEWSLETTER_TOPIC_KEYS];
      setState('done');
      setMsg(r.message);
      resetAfterSubmit(defaultTopics.length ? defaultTopics : topicsField?.options?.map((o) => o.value));
    } catch (err: any) {
      const fe = err instanceof ApiError ? err.fields : undefined;
      if (fe) {
        setFieldErrors(fe);
        setPhoneBad(!!fe.phone);
      }
      setState('error');
      setMsg(err.message);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form) await submitDynamic(form);
    else await submitLegacy();
  };

  const visibleFields = useMemo(() => {
    if (!form) return null;
    const draft: Record<string, any> = { ...values, email: email.trim(), phone: buildPhone(pCode, pLocal), topics };
    return form.fields.filter((f) => isShown(f, draft));
  }, [form, values, email, pCode, pLocal, topics]);

  const emailField = visibleFields?.find((f) => f.key === 'email' && f.type === 'email');
  const otherFields = visibleFields?.filter((f) => f !== emailField) ?? [];

  const renderSubmitButton = (className = '') => (
    <button disabled={state === 'busy'} className={`h-12 shrink-0 rounded-xl bg-primary px-6 text-sm font-semibold text-white shadow-sm shadow-primary/30 transition hover:brightness-110 active:scale-[0.97] disabled:opacity-60 ${className}`}>
      {state === 'busy' ? t('sub.sending') : t('sub.button')}
    </button>
  );

  const renderExtraField = (f: FieldDef) => {
    const label = L(f.labelAr, f.labelEn) + (f.required && f.type !== 'heading' && f.type !== 'note' ? ' *' : '');
    const help = L(f.helpAr ?? '', f.helpEn) || undefined;
    const err = fieldErrors[f.key];
    const optLabel = (o: FieldOption) => L(o.ar, o.en);

    if (f.key === 'phone' && f.type === 'phone') {
      return (
        <div key={f.key}>
          <PhoneField
            code={pCode}
            local={pLocal}
            label={label}
            hint={help}
            error={err || undefined}
            invalid={phoneBad || !!err}
            disabled={state === 'busy'}
            onChange={(c, l) => { setPCode(c); setPLocal(l); setPhoneBad(false); setFieldErrors((prev) => ({ ...prev, phone: '' })); if (state !== 'busy') setState('idle'); }}
          />
        </div>
      );
    }

    if (f.key === 'topics' && f.type === 'multiselect') {
      if (!showTopics && !f.required) return null;
      const opts = f.options ?? [];
      const toggle = (val: string) => {
        setTopics((prev) => (prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]));
        setFieldErrors((prev) => ({ ...prev, topics: '' }));
        if (state !== 'busy') setState('idle');
      };
      return (
        <details key={f.key} open className="mt-3 rounded-xl border border-line bg-white/70 px-4 py-3 text-start">
          <summary className="cursor-pointer text-sm font-semibold text-secondary">{label}</summary>
          <p className="mb-2 mt-2 text-xs text-gray-500">{help ?? t('sub.topicsHint')}</p>
          <div role="group" aria-label={label} className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
            {opts.map((o) => (
              <label key={o.value} className="flex cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" checked={topics.includes(o.value)} onChange={() => toggle(o.value)} className="h-4 w-4 accent-[var(--color-primary,#2748e8)]" />
                <span>{optLabel(o)}</span>
              </label>
            ))}
          </div>
          {err && <p role="alert" className="mt-2 text-xs font-semibold text-red-600">{err}</p>}
        </details>
      );
    }

    if (f.type === 'heading') return <h3 key={f.key} className="mt-3 border-s-4 border-accent ps-3 pt-1 text-start text-sm font-bold text-secondary">{L(f.labelAr, f.labelEn)}</h3>;
    if (f.type === 'note') return <p key={f.key} className="mt-3 rounded-xl bg-canvas p-3 text-start text-xs text-gray-700">{L(f.labelAr, f.labelEn)}</p>;
    if (f.type === 'checkbox') {
      return (
        <div key={f.key} className="mt-3 text-start">
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" aria-invalid={!!err} checked={!!values[f.key]} onChange={(e) => setVal(f.key, e.target.checked)} /><span>{label}</span></label>
          {help && <p className="mt-1 text-xs text-gray-500">{help}</p>}{err && <p role="alert" className="mt-1 text-xs font-semibold text-red-600">{err}</p>}
        </div>
      );
    }
    if (f.type === 'radio' || f.type === 'multiselect') {
      const cur: string[] = f.type === 'radio' ? [values[f.key]].filter(Boolean) : values[f.key] ?? [];
      return (
        <fieldset key={f.key} className="mt-3 space-y-1.5 text-start" aria-invalid={!!err}>
          <legend className="text-xs font-semibold text-secondary">{label}</legend>
          {(f.options ?? []).map((o) => (
            <label key={o.value} className="flex items-center gap-2 text-sm">
              <input type={f.type === 'radio' ? 'radio' : 'checkbox'} name={f.key} checked={cur.includes(o.value)}
                onChange={(e) => setVal(f.key, f.type === 'radio' ? o.value : e.target.checked ? [...cur, o.value] : cur.filter((x) => x !== o.value))} />
              {optLabel(o)}
            </label>
          ))}
          {help && <p className="text-xs text-gray-500">{help}</p>}{err && <p role="alert" className="text-xs font-semibold text-red-600">{err}</p>}
        </fieldset>
      );
    }
    if (f.type === 'file') {
      const list = files[f.key] ?? [];
      return (
        <div key={f.key} className="mt-3 space-y-2 text-start">
          <p className="text-xs font-semibold text-secondary">{label}</p>
          <FilePicker label={L('اختيار ملف', 'Choose a file')} multiple={(f.maxFiles ?? 1) > 1} accept={(f.fileKinds ?? ['image', 'pdf', 'doc']).map((k) => ACCEPT[k]).join(',')}
            hint={`${(f.fileKinds ?? []).join(' / ')} · ≤ ${f.maxSizeMb ?? 5} MB · ${L('حتى', 'up to')} ${f.maxFiles ?? 1}`}
            onChange={(l) => {
              if (!l?.length) return;
              const next = [...list, ...l];
              const m = fieldProblem({ ...f, required: false }, undefined, next, L);
              if (m) { setFieldErrors((prev) => ({ ...prev, [f.key]: m })); return; }
              setFiles((prev) => ({ ...prev, [f.key]: next }));
              setFieldErrors((prev) => ({ ...prev, [f.key]: '' }));
              if (state !== 'busy') setState('idle');
            }} />
          {list.length > 0 && (
            <ul className="space-y-1 text-sm">{list.map((x, i) => <li key={i} className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate">{x.name}</span><button type="button" className="text-xs text-red-600" onClick={() => setFiles((prev) => ({ ...prev, [f.key]: list.filter((_, j) => j !== i) }))}>{L('إزالة', 'Remove')}</button></li>)}</ul>
          )}
          {help && <p className="text-xs text-gray-500">{help}</p>}{err && <p role="alert" className="text-xs font-semibold text-red-600">{err}</p>}
        </div>
      );
    }

    const common = {
      className: `${inputCls}${err ? ' !border-red-500 focus:!ring-red-200' : ''}`,
      value: values[f.key] ?? '',
      'aria-invalid': !!err,
      onChange: (e: React.ChangeEvent<any>) => setVal(f.key, e.target.value),
    };
    return (
      <div key={f.key} className="mt-3 text-start">
        <Field label={label} hint={help} error={err}>
          {f.type === 'textarea' ? <textarea rows={3} maxLength={f.maxLength ?? 5000} {...common} />
            : f.type === 'select' ? <select {...common}><option value="">{L('اختر…', 'Select…')}</option>{(f.options ?? []).map((o) => <option key={o.value} value={o.value}>{optLabel(o)}</option>)}</select>
            : <input type={f.type === 'email' ? 'email' : f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.type === 'url' ? 'url' : f.type === 'phone' ? 'tel' : 'text'}
                dir={['email', 'url', 'phone', 'number'].includes(f.type) ? 'ltr' : undefined} min={f.min} max={f.max} step={f.type === 'number' ? (f.integer ? 1 : 'any') : undefined} maxLength={f.type === 'text' ? f.maxLength ?? 300 : undefined} {...common} />}
        </Field>
      </div>
    );
  };

  if (form && !form.isOpen) {
    return (
      <Reveal className="mx-auto max-w-xl">
        <p className="rounded-2xl bg-amber-50 p-5 text-center text-sm text-amber-800 ring-1 ring-amber-200">{L('باب التقديم على هذا النموذج مغلق حالياً', 'This form is currently closed')}</p>
      </Reveal>
    );
  }

  return (
    <Reveal className="mx-auto max-w-xl">
      <form onSubmit={submit} noValidate>
        {(!form || emailField) && (
          <>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="email" dir="ltr" autoComplete="email" maxLength={190} required={emailField ? !!emailField.required : true}
              value={email} onChange={(e) => { setEmail(e.target.value); setFieldErrors((prev) => ({ ...prev, email: '' })); if (state !== 'busy') setState('idle'); }}
              placeholder={emailField ? L(emailField.labelAr, emailField.labelEn) : t('sub.placeholder')}
              aria-label={emailField ? L(emailField.labelAr, emailField.labelEn) : t('sub.placeholder')}
              aria-invalid={state === 'error' && !!fieldErrors.email || (!form && state === 'error')}
              className={`h-12 min-w-0 flex-1 rounded-xl border bg-white px-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 ${fieldErrors.email || (!form && state === 'error') ? 'border-red-500' : 'border-line'}`}
            />
            {renderSubmitButton()}
          </div>
          {fieldErrors.email && msg !== fieldErrors.email && <p role="alert" className="mt-1 text-start text-xs font-semibold text-red-600">{fieldErrors.email}</p>}
          </>
        )}
        {form ? (
          <>
            {otherFields.map(renderExtraField)}
            {form.requireConsent && (
              <div className="mt-3 text-start">
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-1" aria-invalid={!!fieldErrors._consent} checked={consent} onChange={(e) => { setConsent(e.target.checked); setFieldErrors((prev) => ({ ...prev, _consent: '' })); }} />
                  <span>{L('أوافق على معالجة بياناتي لغرض هذا الطلب وفق ', 'I agree to my data being processed for this request according to the ')}<Link href={href('/privacy')} target="_blank" className="font-bold text-primary underline">{L('سياسة الخصوصية', 'privacy policy')}</Link></span>
                </label>
                {fieldErrors._consent && <p role="alert" className="mt-1 text-xs font-semibold text-red-600">{fieldErrors._consent}</p>}
              </div>
            )}
            <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 opacity-0" value={website} onChange={(e) => setWebsite(e.target.value)} name="website" />
            {!emailField && <div className="mt-3 flex justify-end">{renderSubmitButton()}</div>}
          </>
        ) : (
          <>
            <PhoneField code={pCode} local={pLocal} invalid={phoneBad} disabled={state === 'busy'} onChange={(c, l) => { setPCode(c); setPLocal(l); setPhoneBad(false); if (state !== 'busy') setState('idle'); }} />
            {showTopics && <details open className="mt-3 rounded-xl border border-line bg-white/70 px-4 py-3 text-start">
              <summary className="cursor-pointer text-sm font-semibold text-secondary">{t('sub.topics')}</summary>
              <p className="mb-2 mt-2 text-xs text-gray-500">{t('sub.topicsHint')}</p>
              <NewsletterTopics value={topics} onChange={(v) => { setTopics(v); if (state !== 'busy') setState('idle'); }} />
            </details>}
          </>
        )}
      </form>
      <p role="status" aria-live="polite" className={`text-center text-sm ${msg && (state === 'done' || state === 'error') ? 'mt-3' : ''} ${state === 'error' ? 'text-red-600' : 'text-emerald-700'}`}>{state === 'done' || state === 'error' ? msg : ''}</p>
      {!showTopics && <p className="mt-2 text-center text-xs"><Link href={href('/subscribe')} className="font-semibold text-primary underline-offset-2 hover:underline">{t('sub.already')}</Link></p>}
    </Reveal>
  );
}
