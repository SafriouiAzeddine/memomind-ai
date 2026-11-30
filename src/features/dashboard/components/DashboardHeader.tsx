import { useState } from 'react';
import { Calendar, Plus, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import type { ExecutionScenarioView } from '../../../services/ai/aiTypes';
import { getGreeting } from '../../../services/learning/dashboardService';

interface DashboardHeaderProps {
  displayName: string | null | undefined;
  email: string | null | undefined;
  scenario: ExecutionScenarioView;
  hasCourses: boolean;
}

export function DashboardHeader({ displayName, email, scenario, hasCourses }: DashboardHeaderProps) {
  const navigate = useNavigate();
  const [now] = useState(() => Date.now());
  const greeting = getGreeting(now);

  const firstName =
    displayName?.trim().split(/\s+/)[0] ||
    email?.split('@')[0]?.replace(/[._-]+/g, ' ') ||
    'Student';

  const formattedDate = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(now);

  return (
    <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] pb-6 sm:flex-row sm:items-end">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Calendar size={13} className="text-indigo-500 dark:text-indigo-400" aria-hidden="true" />
            {formattedDate}
          </span>
          <span aria-hidden="true">·</span>
          <Badge
            tone={scenario.tone === 'good' ? 'success' : scenario.tone === 'warn' ? 'warning' : 'primary'}
            icon={<Sparkles size={11} aria-hidden="true" />}
          >
            {scenario.badge}
          </Badge>
        </div>

        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-[28px] dark:text-slate-50">
          {greeting}, {firstName}! Ready to make progress today?
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Your learning journey, organized and powered by hybrid AI.
        </p>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2.5">
        {hasCourses && (
          <Button variant="secondary" icon={<Sparkles size={15} />} onClick={() => navigate('/ai')}>
            Ask AI
          </Button>
        )}
        <Button
          variant="primary"
          size="lg"
          icon={<Plus size={16} aria-hidden="true" />}
          onClick={() => navigate('/courses')}
        >
          Import a new course
        </Button>
      </div>
    </div>
  );
}
