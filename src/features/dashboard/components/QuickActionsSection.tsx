import { BookPlus, CalendarPlus, FileSpreadsheet, HelpCircle, Layers, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Card } from '../../../components/ui/Card';

const actions = [
  {
    id: 'import',
    label: 'Import Course',
    hint: 'PDF, TXT, Markdown',
    icon: BookPlus,
    tone: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300',
    to: '/courses',
  },
  {
    id: 'summary',
    label: 'Generate Summary',
    hint: 'Quick or exam notes',
    icon: FileSpreadsheet,
    tone: 'bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-300',
    to: '/summaries',
  },
  {
    id: 'quiz',
    label: 'Create Quiz',
    hint: 'MCQ & practice exams',
    icon: HelpCircle,
    tone: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300',
    to: '/quizzes',
  },
  {
    id: 'flashcards',
    label: 'Create Flashcards',
    hint: 'Spaced repetition',
    icon: Layers,
    tone: 'bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300',
    to: '/flashcards',
  },
  {
    id: 'ai',
    label: 'Ask AI',
    hint: 'Hybrid local & cloud',
    icon: Sparkles,
    tone: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300',
    to: '/ai',
  },
  {
    id: 'planner',
    label: 'Create Study Plan',
    hint: 'Exam countdown',
    icon: CalendarPlus,
    tone: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300',
    to: '/planner',
  },
] as const;

export function QuickActionsSection() {
  const navigate = useNavigate();

  return (
    <Card>
      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Quick Actions</h2>
      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-2">
        {actions.map(({ id, label, hint, icon: Icon, tone, to }) => (
          <button
            key={id}
            type="button"
            onClick={() => navigate(to)}
            className="group flex items-start gap-2.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-2.5 text-left transition-all hover:border-indigo-300 hover:bg-[var(--bg-subtle)] dark:hover:border-indigo-500/40"
          >
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-transform group-hover:scale-105 ${tone}`}>
              <Icon size={16} aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-semibold text-slate-900 dark:text-slate-100">{label}</span>
              <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">{hint}</span>
            </span>
          </button>
        ))}
      </div>
    </Card>
  );
}
