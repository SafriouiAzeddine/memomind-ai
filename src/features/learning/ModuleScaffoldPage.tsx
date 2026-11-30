import type { ReactNode } from 'react';
import { ArrowRight, BookOpen, CalendarDays, FileSpreadsheet, FolderOpen, HelpCircle, Layers, BarChart3 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';

export type LearningModuleId =
  | 'courses'
  | 'documents'
  | 'summaries'
  | 'quizzes'
  | 'flashcards'
  | 'planner'
  | 'progress';

const MODULES: Record<
  LearningModuleId,
  { title: string; subtitle: string; phase: string; description: string; icon: ReactNode; fallbackTo: string; fallbackLabel: string }
> = {
  courses: {
    title: 'My Courses',
    subtitle: 'Organize your academic subjects, syllabi, and study materials in one place.',
    phase: 'Phase 3 · Course & Document Management',
    description: 'Course workspaces with PDF, TXT, and Markdown import are scheduled for Phase 3. Meanwhile, you can organize materials in Notes or test AI workflows in AI Assistant.',
    icon: <BookOpen size={22} />,
    fallbackTo: '/notes',
    fallbackLabel: 'Open Notes Library',
  },
  documents: {
    title: 'Documents',
    subtitle: 'Import PDFs, lecture slides, and Markdown notes with page-level extraction.',
    phase: 'Phase 3 · Course & Document Management',
    description: 'Interactive PDF preview, drag-and-drop upload, and page-preserving text extraction will live here in Phase 3.',
    icon: <FolderOpen size={22} />,
    fallbackTo: '/ai',
    fallbackLabel: 'Analyze text in AI Assistant',
  },
  summaries: {
    title: 'Summaries',
    subtitle: 'Grounded quick, detailed, chapter, and exam revision summaries.',
    phase: 'Phase 4 · AI Learning Features',
    description: 'Your saved course summaries, definitions, key concepts, and formula sheets will appear here in Phase 4. You can already generate note summaries in the Note Editor.',
    icon: <FileSpreadsheet size={22} />,
    fallbackTo: '/notes',
    fallbackLabel: 'Summarize a Note',
  },
  quizzes: {
    title: 'Quizzes & Practice Exams',
    subtitle: 'Interactive MCQ, True/False, and short-answer exams with explanations.',
    phase: 'Phase 4 · AI Learning Features',
    description: 'Timed practice examinations, weak-topic diagnostics, and saved quiz attempts arrive in Phase 4.',
    icon: <HelpCircle size={22} />,
    fallbackTo: '/ai',
    fallbackLabel: 'Open AI Assistant',
  },
  flashcards: {
    title: 'Flashcards',
    subtitle: 'Spaced-repetition study decks generated from your courses.',
    phase: 'Phase 4 · AI Learning Features',
    description: 'Interactive flip cards, shuffle mode, and spaced repetition scheduling arrive in Phase 4.',
    icon: <Layers size={22} />,
    fallbackTo: '/notes',
    fallbackLabel: 'Browse Notes',
  },
  planner: {
    title: 'Study Planner',
    subtitle: 'Personalized revision schedules tailored to your exam dates and mastery.',
    phase: 'Phase 6 · Study Planner & Analytics',
    description: 'Calendar, daily study targets, and adaptive revision sessions arrive in Phase 6. Today’s tasks are available in Tasks.',
    icon: <CalendarDays size={22} />,
    fallbackTo: '/tasks',
    fallbackLabel: 'Open Tasks',
  },
  progress: {
    title: 'Learning Progress',
    subtitle: 'Track quiz scores, flashcard mastery, and weekly study consistency.',
    phase: 'Phase 6 · Study Planner & Analytics',
    description: 'Comprehensive course progress and quiz performance analytics arrive in Phase 6. AI execution stats are live in Settings.',
    icon: <BarChart3 size={22} />,
    fallbackTo: '/settings',
    fallbackLabel: 'View AI Analytics',
  },
};

export default function ModuleScaffoldPage({ moduleId }: { moduleId: LearningModuleId }) {
  const navigate = useNavigate();
  const cfg = MODULES[moduleId];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">{cfg.title}</h1>
            <Badge tone="primary">{cfg.phase}</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{cfg.subtitle}</p>
        </div>
      </div>

      <Card padding="none" className="overflow-hidden">
        <EmptyState
          className="border-0 rounded-none"
          icon={cfg.icon}
          title={`${cfg.title} workspace is ready to be built`}
          description={cfg.description}
          action={
            <Button variant="primary" iconRight={<ArrowRight size={15} />} onClick={() => navigate(cfg.fallbackTo)}>
              {cfg.fallbackLabel}
            </Button>
          }
          secondaryAction={
            <Button variant="secondary" onClick={() => navigate('/')}>
              Back to Dashboard
            </Button>
          }
        />
      </Card>
    </div>
  );
}
