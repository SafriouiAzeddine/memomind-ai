import { BookOpen, FileSpreadsheet, FileText, HelpCircle, Layers, TrendingUp } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { StatCard } from '../../../components/ui/StatCard';
import type { DashboardMetrics } from '../../../services/learning/dashboardService';

export function DashboardStats({ metrics }: { metrics: DashboardMetrics }) {
  const navigate = useNavigate();

  return (
    <section aria-label="Learning statistics" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
      <StatCard
        label="Total Courses"
        value={metrics.totalCourses}
        tone="indigo"
        icon={<BookOpen size={17} />}
        hint={metrics.totalCourses === 0 ? 'Add your first course' : 'Active workspaces'}
        onClick={() => navigate('/courses')}
      />
      <StatCard
        label="Imported Documents"
        value={metrics.importedDocuments}
        tone="violet"
        icon={<FileText size={17} />}
        hint={metrics.notesCount > 0 ? `${metrics.notesCount} study notes` : 'PDF, TXT, Markdown'}
        onClick={() => navigate('/documents')}
      />
      <StatCard
        label="Summaries"
        value={metrics.summariesGenerated}
        tone="teal"
        icon={<FileSpreadsheet size={17} />}
        hint={metrics.aiSummaryRuns > 0 ? `${metrics.aiSummaryRuns} AI summary runs` : 'Grounded recaps'}
        onClick={() => navigate('/summaries')}
      />
      <StatCard
        label="Quizzes Completed"
        value={metrics.quizzesCompleted}
        tone="amber"
        icon={<HelpCircle size={17} />}
        hint={metrics.averageQuizScore !== null ? `Avg score ${metrics.averageQuizScore}%` : 'No attempts yet'}
        onClick={() => navigate('/quizzes')}
      />
      <StatCard
        label="Flashcards Learned"
        value={metrics.flashcardsLearned}
        tone="emerald"
        icon={<Layers size={17} />}
        hint={metrics.totalFlashcards > 0 ? `of ${metrics.totalFlashcards} total` : 'Spaced repetition'}
        onClick={() => navigate('/flashcards')}
      />
      <StatCard
        label="Learning Progress"
        value={`${metrics.overallProgress}%`}
        tone="indigo"
        icon={<TrendingUp size={17} />}
        hint={metrics.completedSessionsCount > 0 ? `${metrics.completedSessionsCount} sessions done` : 'Across courses'}
        onClick={() => navigate('/progress')}
      />
    </section>
  );
}
