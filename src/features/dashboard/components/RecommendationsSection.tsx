import { ArrowRight, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge, type BadgeTone } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import type { AIRecommendation } from '../../../services/learning/dashboardService';

const toneMap: Record<AIRecommendation['tone'], BadgeTone> = {
  indigo: 'primary',
  violet: 'violet',
  teal: 'teal',
  amber: 'warning',
  emerald: 'success',
};

export function RecommendationsSection({ recommendations }: { recommendations: AIRecommendation[] }) {
  const navigate = useNavigate();

  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300">
            <Sparkles size={15} aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Recommended for You</h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Based on your real study activity</p>
          </div>
        </div>
      </div>

      {recommendations.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-[var(--border-default)] bg-[var(--bg-subtle)] p-4 text-center">
          <p className="text-xs font-medium text-slate-700 dark:text-slate-300">No urgent recommendations right now</p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            As you import courses, complete quizzes, and review flashcards, tailored suggestions appear here.
          </p>
        </div>
      ) : (
        <ul className="mt-4 space-y-2.5">
          {recommendations.map((rec) => (
            <li
              key={rec.id}
              className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]/60 p-3.5 transition-colors hover:bg-[var(--bg-subtle)]"
            >
              <div className="flex items-start justify-between gap-2">
                <Badge tone={toneMap[rec.tone]}>{rec.tag}</Badge>
              </div>
              <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">{rec.title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{rec.reason}</p>
              <div className="mt-2.5 flex justify-end">
                <Button size="xs" variant="ghost" iconRight={<ArrowRight size={12} />} onClick={() => navigate(rec.to)}>
                  {rec.actionLabel}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
