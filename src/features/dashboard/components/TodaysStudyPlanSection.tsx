import { ArrowRight, CalendarCheck, CheckCircle2, Circle, Clock } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import type { TodayPlanActivity } from '../../../services/learning/dashboardService';

interface TodaysStudyPlanSectionProps {
  activities: TodayPlanActivity[];
  onToggle: (activity: TodayPlanActivity) => void;
}

export function TodaysStudyPlanSection({ activities, onToggle }: TodaysStudyPlanSectionProps) {
  const navigate = useNavigate();
  const completedCount = activities.filter((a) => a.completed).length;

  return (
    <Card padding="none" className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
        <div className="flex items-center gap-2">
          <CalendarCheck size={16} className="text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Today&apos;s Study Plan</h2>
          {activities.length > 0 && (
            <Badge tone="neutral">
              {completedCount}/{activities.length} done
            </Badge>
          )}
        </div>
        <Link to="/planner" className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400">
          Open planner
        </Link>
      </div>

      {activities.length === 0 ? (
        <div className="px-5 py-8 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-300">No study sessions or tasks scheduled for today.</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Create a personalized revision schedule in Study Planner or add study tasks.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Button size="sm" variant="primary" onClick={() => navigate('/planner')}>
              Create study plan
            </Button>
            <Button size="sm" variant="secondary" onClick={() => navigate('/tasks')}>
              Add task
            </Button>
          </div>
        </div>
      ) : (
        <ul className="divide-y divide-[var(--border-subtle)]">
          {activities.map((act) => (
            <li key={`${act.sourceKind}-${act.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <button
                  type="button"
                  onClick={() => onToggle(act)}
                  aria-label={act.completed ? `Mark "${act.title}" incomplete` : `Mark "${act.title}" completed`}
                  className="mt-0.5 shrink-0 text-slate-400 transition-colors hover:text-indigo-600 dark:hover:text-indigo-400"
                >
                  {act.completed ? (
                    <CheckCircle2 size={18} className="text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Circle size={18} />
                  )}
                </button>
                <div className="min-w-0">
                  <p
                    className={`truncate text-sm font-medium ${
                      act.completed ? 'text-slate-400 line-through dark:text-slate-500' : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {act.title}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>{act.courseLabel}</span>
                    {act.estimatedMinutes !== null && (
                      <span className="inline-flex items-center gap-1">
                        <Clock size={11} aria-hidden="true" />
                        {act.estimatedMinutes} min
                      </span>
                    )}
                    {act.overdue && <Badge tone="error">Overdue</Badge>}
                    {act.priority === 'high' && !act.overdue && <Badge tone="warning">High priority</Badge>}
                  </div>
                </div>
              </div>

              <Button
                size="xs"
                variant="ghost"
                iconRight={<ArrowRight size={12} />}
                onClick={() => navigate(act.actionTo)}
              >
                {act.actionLabel}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
