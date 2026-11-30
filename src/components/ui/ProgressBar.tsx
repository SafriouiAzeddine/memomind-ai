type ProgressTone = 'primary' | 'violet' | 'teal' | 'success' | 'warning';

const barTones: Record<ProgressTone, string> = {
  primary: 'bg-indigo-600 dark:bg-indigo-500',
  violet: 'bg-violet-600 dark:bg-violet-500',
  teal: 'bg-teal-600 dark:bg-teal-500',
  success: 'bg-emerald-500 dark:bg-emerald-400',
  warning: 'bg-amber-500 dark:bg-amber-400',
};

interface ProgressBarProps {
  value: number;
  max?: number;
  label?: string;
  showValue?: boolean;
  tone?: ProgressTone;
  size?: 'sm' | 'md';
  className?: string;
}

export function ProgressBar({
  value,
  max = 100,
  label,
  showValue = false,
  tone = 'primary',
  size = 'md',
  className = '',
}: ProgressBarProps) {
  const safeMax = max <= 0 ? 100 : max;
  const pct = Math.max(0, Math.min(100, Math.round((value / safeMax) * 100)));

  return (
    <div className={className}>
      {(label || showValue) && (
        <div className="mb-1.5 flex items-center justify-between text-xs">
          {label && <span className="font-medium text-slate-600 dark:text-slate-300">{label}</span>}
          {showValue && <span className="font-semibold tabular-nums text-slate-700 dark:text-slate-200">{pct}%</span>}
        </div>
      )}
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={label ?? 'Progress'}
        className={`w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 ${size === 'sm' ? 'h-1.5' : 'h-2'}`}
      >
        <div className={`h-full rounded-full transition-all duration-300 ease-out ${barTones[tone]}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
