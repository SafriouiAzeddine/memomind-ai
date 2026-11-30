import type { ReactNode } from 'react';
import { Card } from './Card';

export type StatTone = 'indigo' | 'violet' | 'teal' | 'emerald' | 'amber' | 'slate';

const toneStyles: Record<StatTone, string> = {
  indigo: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300',
  violet: 'bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300',
  teal: 'bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-300',
  emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300',
  amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300',
  slate: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
};

interface StatCardProps {
  label: string;
  value: string | number;
  icon: ReactNode;
  tone?: StatTone;
  hint?: string;
  trend?: { label: string; positive?: boolean };
  onClick?: () => void;
}

export function StatCard({ label, value, icon, tone = 'indigo', hint, trend, onClick }: StatCardProps) {
  return (
    <Card
      interactive={Boolean(onClick)}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => (e.key === 'Enter' || e.key === ' ') && onClick() : undefined}
      padding="sm"
      className={onClick ? 'cursor-pointer' : ''}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">{value}</p>
        </div>
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${toneStyles[tone]}`} aria-hidden="true">
          {icon}
        </span>
      </div>
      {(hint || trend) && (
        <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
          {hint && <span className="truncate text-slate-500 dark:text-slate-400">{hint}</span>}
          {trend && (
            <span
              className={`shrink-0 font-medium ${
                trend.positive ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {trend.label}
            </span>
          )}
        </div>
      )}
    </Card>
  );
}
