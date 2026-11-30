import { useCallback, useState } from 'react';
import type { ReactNode } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { ToastContext, type ToastContextValue, type ToastMessage, type ToastTone } from './toastContext';

const toneStyle: Record<ToastTone, { box: string; icon: ReactNode }> = {
  success: {
    box: 'border-emerald-200 bg-[var(--bg-surface)] text-slate-900 dark:border-emerald-500/30 dark:text-slate-100',
    icon: <CheckCircle2 size={17} className="shrink-0 text-emerald-600 dark:text-emerald-400" />,
  },
  info: {
    box: 'border-indigo-200 bg-[var(--bg-surface)] text-slate-900 dark:border-indigo-500/30 dark:text-slate-100',
    icon: <Info size={17} className="shrink-0 text-indigo-600 dark:text-indigo-400" />,
  },
  warning: {
    box: 'border-amber-200 bg-[var(--bg-surface)] text-slate-900 dark:border-amber-500/30 dark:text-slate-100',
    icon: <AlertTriangle size={17} className="shrink-0 text-amber-600 dark:text-amber-400" />,
  },
  error: {
    box: 'border-red-200 bg-[var(--bg-surface)] text-slate-900 dark:border-red-500/30 dark:text-slate-100',
    icon: <AlertCircle size={17} className="shrink-0 text-red-600 dark:text-red-400" />,
  },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = crypto.randomUUID();
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      window.setTimeout(() => dismiss(id), 4500);
    },
    [dismiss],
  );

  const value: ToastContextValue = {
    push,
    success: (title, description) => push({ title, description, tone: 'success' }),
    info: (title, description) => push({ title, description, tone: 'info' }),
    warning: (title, description) => push({ title, description, tone: 'warning' }),
    error: (title, description) => push({ title, description, tone: 'error' }),
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
      >
        {toasts.map((t) => {
          const style = toneStyle[t.tone];
          return (
            <div
              key={t.id}
              role="status"
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-[var(--shadow-lg)] ${style.box}`}
            >
              <span className="mt-0.5">{style.icon}</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{t.title}</p>
                {t.description && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t.description}</p>}
              </div>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss notification"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
