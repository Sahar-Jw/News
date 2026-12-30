'use client';
import { currentLang } from '@/lib/lang';
import { friendlyError } from '@/lib/error-text';
import { LoadFailedBar } from './load-failed';
import { createContext, useCallback, useContext, useState } from 'react';

type Kind = 'ok' | 'err';
const Ctx = createContext<(msg: string, kind?: Kind) => void>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<{ id: number; msg: string; kind: Kind }[]>([]);
  const push = useCallback((msg: string, kind: Kind = 'ok') => {
    const id = Date.now() + Math.random();
    // an error text that is English-only (a browser or library message) is replaced by a sentence in the page language
    if (kind === 'err') msg = friendlyError(msg, currentLang());
    // the same message is shown once, however many times it is raised
    setItems((s) => [...s.filter((x) => x.msg !== msg || x.kind !== kind), { id, msg, kind }]);
    // an error stays long enough to be read (longer texts longer); it can also be closed by hand
    const ms = kind === 'ok' ? 4500 : Math.min(20000, Math.max(8000, msg.length * 90));
    setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), ms);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <LoadFailedBar />
      <div className="fixed bottom-4 start-4 z-[300] flex max-w-sm flex-col gap-2 pointer-events-none" role="status" aria-live="polite">
        {items.map((i) => (
          <div key={i.id} role={i.kind === 'err' ? 'alert' : undefined} className={`pointer-events-auto flex items-start gap-3 rounded-lg px-4 py-3 text-sm leading-6 text-white shadow-lg ${i.kind === 'ok' ? 'bg-emerald-600' : 'bg-red-600'}`}>
            <span className="min-w-0 flex-1 break-words">{i.msg}</span>
            <button type="button" aria-label={currentLang() === 'ar' ? 'إغلاق' : 'Close'} className="shrink-0 text-lg leading-6 opacity-80 hover:opacity-100" onClick={() => setItems((s) => s.filter((x) => x.id !== i.id))}>×</button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
export const useToast = () => useContext(Ctx);
