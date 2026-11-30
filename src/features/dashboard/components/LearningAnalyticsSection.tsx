import { BarChart3, CheckCircle2, HelpCircle, Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from '../../../components/ui/Card';
import { ProgressBar } from '../../../components/ui/ProgressBar';
import type { ContinueCourseCard, WeeklyActivityDay } from '../../../services/learning/dashboardService';

interface LearningAnalyticsSectionProps {
  weeklyActivity: WeeklyActivityDay[];
  recentQuizScores: { id: string; title: string; score: number; completedAt: number }[];
  flashcardBreakdown: { newCount: number; learningCount: number; learnedCount: number; dueCount: number };
  courses: ContinueCourseCard[];
  completedSessionsCount: number;
}

export function LearningAnalyticsSection({
  weeklyActivity,
  recentQuizScores,
  flashcardBreakdown,
  courses,
  completedSessionsCount,
}: LearningAnalyticsSectionProps) {
  const maxDayCount = Math.max(1, ...weeklyActivity.map((d) => d.count));
  const totalWeeklyActions = weeklyActivity.reduce((sum, d) => sum + d.count, 0);
  const totalCards = flashcardBreakdown.newCount + flashcardBreakdown.learningCount + flashcardBreakdown.learnedCount;
  const masteryPct = totalCards > 0 ? Math.round((flashcardBreakdown.learnedCount / totalCards) * 100) : 0;

  return (
    <section aria-labelledby="learning-analytics-heading" className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 id="learning-analytics-heading" className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Learning Progress &amp; Analytics
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real activity across study sessions, quizzes, flashcards, and notes.
          </p>
        </div>
        <Link to="/progress" className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400">
          Detailed analytics →
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Weekly Study Activity */}
        <Card>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 size={16} className="text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Weekly Study Activity</h3>
            </div>
            <span className="text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
              {totalWeeklyActions} {totalWeeklyActions === 1 ? 'action' : 'actions'} (7d)
            </span>
          </div>

          <div className="mt-5 flex h-32 items-end justify-between gap-2">
            {weeklyActivity.map((day) => {
              const heightPct = day.count === 0 ? 6 : Math.max(14, Math.round((day.count / maxDayCount) * 100));
              return (
                <div key={day.dateISO} className="flex flex-1 flex-col items-center gap-1.5">
                  <span className="text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                    {day.count > 0 ? day.count : ''}
                  </span>
                  <div className="flex h-20 w-full items-end justify-center">
                    <div
                      title={`${day.dateISO}: ${day.count} study actions`}
                      className={`w-full max-w-8 rounded-t-md transition-all duration-300 ${
                        day.count > 0
                          ? 'bg-gradient-to-t from-indigo-600 to-violet-500 dark:from-indigo-500 dark:to-violet-400'
                          : 'bg-slate-100 dark:bg-slate-800'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">{day.label}</span>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Quiz Performance & Flashcard Mastery */}
        <Card className="flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HelpCircle size={16} className="text-violet-600 dark:text-violet-400" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Quiz Performance &amp; Mastery</h3>
              </div>
              <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                <CheckCircle2 size={13} className="text-emerald-600 dark:text-emerald-400" />
                {completedSessionsCount} sessions done
              </span>
            </div>

            {recentQuizScores.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                Complete your first practice quiz to visualize score trends here.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {recentQuizScores.slice(-3).map((q) => (
                  <ProgressBar
                    key={q.id}
                    value={q.score}
                    label={q.title}
                    showValue
                    size="sm"
                    tone={q.score >= 80 ? 'success' : q.score >= 60 ? 'primary' : 'warning'}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-3">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                <Layers size={14} className="text-teal-600 dark:text-teal-400" />
                Flashcard Mastery ({flashcardBreakdown.learnedCount}/{totalCards})
              </span>
              <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">{masteryPct}%</span>
            </div>
            <div className="mt-2">
              <ProgressBar value={masteryPct} tone="teal" size="sm" />
            </div>
            <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-500 dark:text-slate-400">
              <span>New: {flashcardBreakdown.newCount}</span>
              <span>Learning: {flashcardBreakdown.learningCount}</span>
              <span>Learned: {flashcardBreakdown.learnedCount}</span>
              <span>Due now: {flashcardBreakdown.dueCount}</span>
            </div>
          </div>
        </Card>
      </div>

      {courses.length > 0 && (
        <Card>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Progress by Course</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {courses.map((c) => (
              <ProgressBar key={c.id} value={c.progress} label={c.title} showValue size="sm" tone="primary" />
            ))}
          </div>
        </Card>
      )}
    </section>
  );
}
