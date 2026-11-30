import type { ReactNode } from 'react';
import { Brain, Moon, Sun } from 'lucide-react';
import { IconButton } from '../../components/ui/IconButton';
import { useTheme } from '../../hooks/useTheme';

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const { isDark, toggleTheme } = useTheme();

  return (
    <div className="relative flex min-h-full items-center justify-center bg-[var(--bg-app)] px-4 py-10">
      <div className="absolute right-4 top-4">
        <IconButton
          label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          icon={isDark ? <Sun size={16} /> : <Moon size={16} />}
          variant="secondary"
          onClick={toggleTheme}
        />
      </div>
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm">
            <Brain size={20} aria-hidden="true" />
          </span>
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
            MemoMind AI
          </span>
        </div>
        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-md)]">
          <h1 className="text-lg font-bold text-slate-900 dark:text-slate-50">{title}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
          <div className="mt-5">{children}</div>
        </div>
      </div>
    </div>
  );
}
