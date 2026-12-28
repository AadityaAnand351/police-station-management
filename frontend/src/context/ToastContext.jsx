import { createContext, useCallback, useContext, useState } from 'react';
import { Check, CircleAlert, X } from 'lucide-react';

const ToastContext = createContext(null);
const TONE = { ok: { icon: Check, mark: 'bg-ok' }, bad: { icon: CircleAlert, mark: 'bg-bad' } };
let seq = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const push = useCallback(
    (message, tone = 'ok') => {
      const id = ++seq;
      setToasts((t) => [...t, { id, message, tone }]);
      setTimeout(() => dismiss(id), 4500);
    },
    [dismiss]
  );
  const toast = { success: (m) => push(m, 'ok'), error: (m) => push(m, 'bad') };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2.5 w-[380px] max-w-[calc(100vw-32px)]" role="status" aria-live="polite">
        {toasts.map((t) => {
          const { icon: Icon, mark } = TONE[t.tone];
          return (
            <div key={t.id} className="flex items-stretch rounded-xs border border-line-strong bg-white shadow-pop overflow-hidden animate-toast">
              <span className={`flex items-center justify-center shrink-0 w-11 text-white ${mark}`} aria-hidden><Icon size={18} /></span>
              <span className="flex-1 min-w-0 px-3.5 py-3 leading-5 text-ink break-words">{t.message}</span>
              <button type="button" onClick={() => dismiss(t.id)} className="flex items-center justify-center shrink-0 size-8 m-1.5 rounded-xs text-ink-3 transition-colors duration-100 hover:bg-steel-50 hover:text-ink" aria-label="Dismiss">
                <X size={15} aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
