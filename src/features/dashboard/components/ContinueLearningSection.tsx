import { ArrowRight, BookOpen, FileText, FolderOpen, Plus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { ProgressBar } from '../../../components/ui/ProgressBar';
import type { ContinueCourseCard, ContinueDocumentItem } from '../../../services/learning/dashboardService';
import type { CourseColor } from '../../../types/learning';

const courseBadgeColors: Record<CourseColor, string> = {
  indigo: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300',
  violet: 'bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300',
  teal: 'bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-300',
  emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300',
  amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300',
  rose: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300',
};

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

interface ContinueLearningSectionProps {
  courses: ContinueCourseCard[];
  recentItems: ContinueDocumentItem[];
}

export function ContinueLearningSection({ courses, recentItems }: ContinueLearningSectionProps) {
  const navigate = useNavigate();

  return (
    <section aria-labelledby="continue-learning-heading" className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 id="continue-learning-heading" className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Continue Learning
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Pick up right where you left off across your courses and study materials.
          </p>
        </div>
        <Link to="/courses" className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400">
          All courses
          <ArrowRight size={13} />
        </Link>
      </div>

      {courses.length === 0 ? (
        <Card className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
              <BookOpen size={19} />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">No courses created yet</h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Create a course and import PDF, TXT, or Markdown materials to unlock summaries, quizzes, and flashcards.
              </p>
            </div>
          </div>
          <Button variant="primary" size="sm" icon={<Plus size={14} />} onClick={() => navigate('/courses')}>
            Import course
          </Button>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {courses.map((course) => (
            <Card key={course.id} interactive padding="sm" className="flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${courseBadgeColors[course.color]}`}>
                    <BookOpen size={17} aria-hidden="true" />
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Active {dateFormat.format(course.lastActivityAt)}
                  </span>
                </div>
                <h3 className="mt-3 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{course.title}</h3>
                <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {course.description}
                </p>
              </div>

              <div className="space-y-3">
                <ProgressBar value={course.progress} label={`${course.documentCount} ${course.documentCount === 1 ? 'document' : 'documents'}`} showValue size="sm" />
                <div className="flex justify-end">
                  <Button size="xs" variant="outline" iconRight={<ArrowRight size={13} />} onClick={() => navigate(course.to)}>
                    Continue
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {recentItems.length > 0 && (
        <Card padding="none" className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Recently opened materials
            </span>
            <Link to="/notes" className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400">
              Browse all
            </Link>
          </div>
          <ul className="divide-y divide-[var(--border-subtle)]">
            {recentItems.map((item) => (
              <li key={`${item.kind}-${item.id}`}>
                <Link
                  to={item.to}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-[var(--bg-subtle)]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--bg-subtle)] text-slate-500 dark:text-slate-400">
                      {item.kind === 'document' ? <FolderOpen size={14} /> : <FileText size={14} />}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">{item.title}</p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">{item.subtitle}</p>
                    </div>
                  </div>
                  <time className="shrink-0 text-xs text-slate-400 dark:text-slate-500">{dateFormat.format(item.updatedAt)}</time>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}
