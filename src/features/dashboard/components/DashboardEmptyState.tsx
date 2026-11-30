import { BookOpen, FileSpreadsheet, HelpCircle, Layers, Plus, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';

const examples = [
  {
    title: 'Import your courses',
    desc: 'Upload PDF lectures, TXT, or Markdown notes organized by subject and chapter.',
    icon: BookOpen,
    tone: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300',
  },
  {
    title: 'Generate grounded summaries',
    desc: 'Turn dense chapters into quick recaps, definitions, key concepts, and formula sheets.',
    icon: FileSpreadsheet,
    tone: 'bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-300',
  },
  {
    title: 'Practice with quizzes & flashcards',
    desc: 'Build exam-style quizzes with explanations and spaced-repetition flashcard decks.',
    icon: HelpCircle,
    tone: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300',
  },
  {
    title: 'Study with Hybrid AI',
    desc: 'Ask questions across documents using on-device Gemini Nano or Firebase Cloud AI.',
    icon: Layers,
    tone: 'bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300',
  },
] as const;

export function DashboardEmptyState() {
  const navigate = useNavigate();

  return (
    <div className="space-y-6">
      <Card padding="lg" className="overflow-hidden">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
              <Sparkles size={13} aria-hidden="true" />
              Welcome to MemoMind AI
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50">
              Turn your course materials into active mastery
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              MemoMind AI organizes your academic courses offline-first, extracts key knowledge from PDFs and notes,
              and helps you revise with grounded summaries, interactive quizzes, flashcards, and personalized study plans.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Button variant="primary" size="lg" icon={<Plus size={16} />} onClick={() => navigate('/courses')}>
                Import your first course
              </Button>
              <Button variant="secondary" size="lg" onClick={() => navigate('/notes/new')}>
                Create a study note
              </Button>
            </div>
          </div>

          <div className="flex justify-center lg:col-span-5" aria-hidden="true">
            <svg viewBox="0 0 320 220" className="w-full max-w-xs text-indigo-600 dark:text-indigo-400" fill="none">
              <rect x="24" y="24" width="272" height="172" rx="18" className="fill-indigo-50/80 dark:fill-indigo-950/40 stroke-indigo-200 dark:stroke-indigo-500/30" strokeWidth="1.5" />
              <rect x="44" y="46" width="132" height="84" rx="12" className="fill-white dark:fill-slate-900 stroke-slate-200 dark:stroke-slate-700" strokeWidth="1.5" />
              <rect x="58" y="62" width="68" height="8" rx="4" className="fill-indigo-500/80" />
              <rect x="58" y="78" width="98" height="6" rx="3" className="fill-slate-200 dark:fill-slate-700" />
              <rect x="58" y="92" width="82" height="6" rx="3" className="fill-slate-200 dark:fill-slate-700" />
              <rect x="58" y="106" width="54" height="10" rx="5" className="fill-teal-500/75" />
              <rect x="190" y="46" width="86" height="54" rx="12" className="fill-white dark:fill-slate-900 stroke-slate-200 dark:stroke-slate-700" strokeWidth="1.5" />
              <circle cx="212" cy="73" r="12" className="fill-violet-500/20 stroke-violet-500" strokeWidth="1.5" />
              <path d="M207 73l3 3 7-7" className="stroke-violet-600 dark:stroke-violet-400" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <rect x="232" y="65" width="32" height="6" rx="3" className="fill-slate-300 dark:fill-slate-600" />
              <rect x="232" y="77" width="24" height="5" rx="2.5" className="fill-slate-200 dark:fill-slate-700" />
              <rect x="190" y="112" width="86" height="62" rx="12" className="fill-white dark:fill-slate-900 stroke-slate-200 dark:stroke-slate-700" strokeWidth="1.5" />
              <rect x="204" y="150" width="10" height="14" rx="3" className="fill-indigo-300 dark:fill-indigo-700" />
              <rect x="220" y="140" width="10" height="24" rx="3" className="fill-indigo-500" />
              <rect x="236" y="132" width="10" height="32" rx="3" className="fill-violet-500" />
              <rect x="252" y="124" width="10" height="40" rx="3" className="fill-teal-500" />
              <rect x="44" y="142" width="132" height="32" rx="10" className="fill-white dark:fill-slate-900 stroke-slate-200 dark:stroke-slate-700" strokeWidth="1.5" />
              <circle cx="62" cy="158" r="7" className="fill-amber-400/30 stroke-amber-500" strokeWidth="1.5" />
              <rect x="76" y="155" width="76" height="6" rx="3" className="fill-slate-300 dark:fill-slate-600" />
            </svg>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {examples.map(({ title, desc, icon: Icon, tone }) => (
          <Card key={title} padding="sm">
            <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${tone}`}>
              <Icon size={17} aria-hidden="true" />
            </span>
            <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{desc}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
