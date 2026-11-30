import type { LocalAIHistory, LocalNote, LocalTask } from '../database/db';
import type { LocalModelStatus } from '../../types/ai';
import type {
  Course,
  CourseColor,
  CourseDocument,
  CourseSummary,
  Flashcard,
  FlashcardReview,
  QuizAttempt,
  StudyPlan,
  StudySession,
} from '../../types/learning';

export interface DashboardInput {
  courses: Course[];
  documents: CourseDocument[];
  summaries: CourseSummary[];
  quizAttempts: QuizAttempt[];
  flashcards: Flashcard[];
  flashcardReviews: FlashcardReview[];
  studyPlans: StudyPlan[];
  studySessions: StudySession[];
  notes: LocalNote[];
  tasks: LocalTask[];
  aiHistory: LocalAIHistory[];
  localModelStatus: LocalModelStatus;
  now: number;
  todayISO: string;
}

export interface DashboardMetrics {
  totalCourses: number;
  importedDocuments: number;
  summariesGenerated: number;
  aiSummaryRuns: number;
  quizzesCompleted: number;
  averageQuizScore: number | null;
  flashcardsLearned: number;
  totalFlashcards: number;
  overallProgress: number;
  notesCount: number;
  pendingTasksCount: number;
  completedSessionsCount: number;
}

export interface ContinueCourseCard {
  id: string;
  title: string;
  description: string;
  documentCount: number;
  lastActivityAt: number;
  progress: number;
  color: CourseColor;
  to: string;
}

export interface ContinueDocumentItem {
  id: string;
  kind: 'document' | 'note';
  title: string;
  subtitle: string;
  updatedAt: number;
  to: string;
}

export interface TodayPlanActivity {
  id: string;
  sourceKind: 'session' | 'task';
  title: string;
  courseLabel: string;
  estimatedMinutes: number | null;
  completed: boolean;
  priority?: 'low' | 'medium' | 'high';
  overdue?: boolean;
  actionTo: string;
  actionLabel: string;
}

export interface AIRecommendation {
  id: string;
  title: string;
  reason: string;
  tag: string;
  tone: 'indigo' | 'violet' | 'teal' | 'amber' | 'emerald';
  actionLabel: string;
  to: string;
}

export interface WeeklyActivityDay {
  dateISO: string;
  label: string;
  count: number;
}

export interface DashboardViewModel {
  isFirstTimeEmpty: boolean;
  metrics: DashboardMetrics;
  continueCourses: ContinueCourseCard[];
  recentItems: ContinueDocumentItem[];
  todayActivities: TodayPlanActivity[];
  recommendations: AIRecommendation[];
  weeklyActivity: WeeklyActivityDay[];
  recentQuizScores: { id: string; title: string; score: number; completedAt: number }[];
  flashcardBreakdown: { newCount: number; learningCount: number; learnedCount: number; dueCount: number };
}

function toISODate(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getGreeting(now = Date.now()): string {
  const hour = new Date(now).getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function buildDashboardViewModel(input: DashboardInput): DashboardViewModel {
  const courses = input.courses.filter((c) => !c.deletedAt);
  const documents = input.documents.filter((d) => !d.deletedAt);
  const summaries = input.summaries.filter((s) => !s.deletedAt);
  const flashcards = input.flashcards.filter((f) => !f.deletedAt);
  const studyPlans = input.studyPlans.filter((p) => !p.deletedAt);
  const studySessions = input.studySessions.filter((s) => !s.deletedAt);
  const notes = input.notes.filter((n) => !n.deletedAt);
  const tasks = input.tasks.filter((t) => !t.deletedAt);

  const isFirstTimeEmpty =
    courses.length === 0 &&
    documents.length === 0 &&
    summaries.length === 0 &&
    input.quizAttempts.length === 0 &&
    flashcards.length === 0 &&
    notes.length === 0 &&
    tasks.length === 0;

  const aiSummaryRuns = input.aiHistory.filter((h) => h.taskType === 'summary').length;
  const summariesGenerated = summaries.length;
  const quizzesCompleted = input.quizAttempts.length;
  const averageQuizScore =
    quizzesCompleted > 0
      ? Math.round(input.quizAttempts.reduce((sum, a) => sum + a.score, 0) / quizzesCompleted)
      : null;

  const learnedCount = flashcards.filter((f) => f.status === 'learned').length;
  const learningCount = flashcards.filter((f) => f.status === 'learning').length;
  const newCount = flashcards.filter((f) => f.status === 'new').length;
  const dueCount = flashcards.filter((f) => f.status !== 'learned' && f.nextReviewAt <= input.now).length;

  const pendingTasksCount = tasks.filter((t) => t.status !== 'done').length;
  const doneTasksCount = tasks.filter((t) => t.status === 'done').length;
  const completedSessionsCount = studySessions.filter((s) => s.completed).length;

  let overallProgress = 0;
  if (courses.length > 0) {
    overallProgress = Math.round(courses.reduce((sum, c) => sum + c.progress, 0) / courses.length);
  } else if (tasks.length > 0) {
    overallProgress = Math.round((doneTasksCount / tasks.length) * 100);
  } else if (flashcards.length > 0) {
    overallProgress = Math.round((learnedCount / flashcards.length) * 100);
  }

  // Continue Learning courses
  const docCountByCourse = new Map<string, number>();
  for (const d of documents) {
    docCountByCourse.set(d.courseId, (docCountByCourse.get(d.courseId) ?? 0) + 1);
  }

  const continueCourses: ContinueCourseCard[] = [...courses]
    .sort((a, b) => (b.lastOpenedAt || b.updatedAt) - (a.lastOpenedAt || a.updatedAt))
    .slice(0, 4)
    .map((c) => ({
      id: c.id,
      title: c.title,
      description: c.description || c.subject || 'Academic course workspace',
      documentCount: docCountByCourse.get(c.id) ?? 0,
      lastActivityAt: c.lastOpenedAt || c.updatedAt,
      progress: c.progress,
      color: c.color,
      to: `/documents?course=${encodeURIComponent(c.id)}`,
    }));

  const courseTitleMap = new Map(courses.map((c) => [c.id, c.title]));
  const noteTitleMap = new Map(notes.map((n) => [n.id, n.title]));

  const recentItems: ContinueDocumentItem[] = [
    ...documents.map((d) => ({
      id: d.id,
      kind: 'document' as const,
      title: d.title || d.fileName,
      subtitle: `${courseTitleMap.get(d.courseId) ?? 'Course'} · ${d.format.toUpperCase()}${d.pageCount ? ` · ${d.pageCount} pages` : ''}`,
      updatedAt: d.lastOpenedAt || d.updatedAt,
      to: `/documents?doc=${encodeURIComponent(d.id)}`,
    })),
    ...notes.map((n) => ({
      id: n.id,
      kind: 'note' as const,
      title: n.title || 'Untitled note',
      subtitle: `${n.folder ? `${n.folder} · ` : ''}${n.category || 'Note'}`,
      updatedAt: n.updatedAt,
      to: `/notes/${n.id}`,
    })),
  ]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 5);

  // Today's Study Plan: explicit studySessions for today + tasks due today/overdue (or top pending tasks)
  const todaySessions: TodayPlanActivity[] = studySessions
    .filter((s) => s.scheduledDate === input.todayISO)
    .map((s) => ({
      id: s.id,
      sourceKind: 'session' as const,
      title: s.title,
      courseLabel: s.courseName || (s.courseId ? courseTitleMap.get(s.courseId) ?? 'Course' : 'Study Session'),
      estimatedMinutes: s.estimatedMinutes,
      completed: s.completed,
      actionTo: s.kind === 'quiz' ? '/quizzes' : s.kind === 'flashcards' ? '/flashcards' : '/planner',
      actionLabel: s.kind === 'quiz' ? 'Open quiz' : s.kind === 'flashcards' ? 'Review deck' : 'Open plan',
    }));

  const dueOrOverdueTasks = tasks
    .filter((t) => t.dueDate && t.dueDate <= input.todayISO)
    .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));

  const fallbackPendingTasks =
    todaySessions.length === 0 && dueOrOverdueTasks.length === 0
      ? tasks.filter((t) => t.status !== 'done').slice(0, 4)
      : [];

  const taskActivities: TodayPlanActivity[] = [...dueOrOverdueTasks, ...fallbackPendingTasks]
    .slice(0, 5)
    .map((t) => ({
      id: t.id,
      sourceKind: 'task' as const,
      title: t.title,
      courseLabel: t.noteId ? noteTitleMap.get(t.noteId) || 'Linked note' : 'Study task',
      estimatedMinutes: null,
      completed: t.status === 'done',
      priority: t.priority,
      overdue: Boolean(t.status !== 'done' && t.dueDate && t.dueDate < input.todayISO),
      actionTo: t.noteId ? `/notes/${t.noteId}` : '/tasks',
      actionLabel: t.noteId ? 'Open note' : 'View task',
    }));

  const todayActivities = [...todaySessions, ...taskActivities].slice(0, 6);

  // Real data-driven AI recommendations
  const recommendations: AIRecommendation[] = [];

  const weakAttempt = [...input.quizAttempts]
    .sort((a, b) => b.completedAt - a.completedAt)
    .find((a) => a.score < 75 || a.weakTopics.length > 0);
  if (weakAttempt) {
    const topicText = weakAttempt.weakTopics.length > 0 ? weakAttempt.weakTopics.slice(0, 2).join(', ') : weakAttempt.quizTitle;
    recommendations.push({
      id: `weak-quiz-${weakAttempt.id}`,
      title: `Review ${topicText}`,
      reason: `Your score on "${weakAttempt.quizTitle}" was ${weakAttempt.score}%. A targeted review can close those gaps.`,
      tag: 'Quiz feedback',
      tone: 'amber',
      actionLabel: 'Practice in AI',
      to: '/ai',
    });
  }

  if (dueCount > 0) {
    recommendations.push({
      id: 'due-flashcards',
      title: `Review ${dueCount} due ${dueCount === 1 ? 'flashcard' : 'flashcards'}`,
      reason: 'Scheduled by spaced repetition to keep concepts fresh before forgetting sets in.',
      tag: 'Spaced repetition',
      tone: 'violet',
      actionLabel: 'Study flashcards',
      to: '/flashcards',
    });
  }

  const docWithoutSummary = documents.find((d) => !summaries.some((s) => s.documentId === d.id));
  if (docWithoutSummary) {
    recommendations.push({
      id: `summarize-doc-${docWithoutSummary.id}`,
      title: `Generate a summary for "${docWithoutSummary.title}"`,
      reason: 'You imported this course document recently and have not generated a grounded summary yet.',
      tag: 'Next step',
      tone: 'indigo',
      actionLabel: 'Summarize',
      to: '/summaries',
    });
  }

  const docWithoutCards = documents.find((d) => !flashcards.some((f) => f.documentId === d.id));
  if (docWithoutCards && recommendations.length < 4) {
    recommendations.push({
      id: `flashcards-doc-${docWithoutCards.id}`,
      title: `Create flashcards from "${docWithoutCards.title}"`,
      reason: 'Turn key concepts and definitions from this document into active recall cards.',
      tag: 'Active recall',
      tone: 'teal',
      actionLabel: 'Create deck',
      to: '/flashcards',
    });
  }

  const courseWithoutPlan = courses.find((c) => !studyPlans.some((p) => p.courseId === c.id));
  if (courseWithoutPlan && recommendations.length < 4) {
    recommendations.push({
      id: `plan-course-${courseWithoutPlan.id}`,
      title: `Build a study plan for "${courseWithoutPlan.title}"`,
      reason: 'Set your exam date and daily study budget to generate structured revision sessions.',
      tag: 'Planning',
      tone: 'indigo',
      actionLabel: 'Create plan',
      to: '/planner',
    });
  }

  const overdueTaskCount = tasks.filter((t) => t.status !== 'done' && t.dueDate && t.dueDate < input.todayISO).length;
  if (overdueTaskCount > 0 && recommendations.length < 4) {
    recommendations.push({
      id: 'overdue-tasks',
      title: `Catch up on ${overdueTaskCount} overdue ${overdueTaskCount === 1 ? 'task' : 'tasks'}`,
      reason: 'Clearing overdue study tasks keeps your revision schedule on track.',
      tag: 'Schedule',
      tone: 'amber',
      actionLabel: 'Open tasks',
      to: '/tasks',
    });
  }

  const summarizedNoteIds = new Set(input.aiHistory.filter((h) => h.taskType === 'summary' && h.noteId).map((h) => h.noteId));
  const noteToSummarize = notes.find((n) => n.content.trim().length > 120 && !summarizedNoteIds.has(n.id));
  if (noteToSummarize && recommendations.length < 4) {
    recommendations.push({
      id: `summarize-note-${noteToSummarize.id}`,
      title: `Summarize "${noteToSummarize.title || 'Untitled note'}"`,
      reason: 'Generate key points or extract actionable revision tasks from this note.',
      tag: 'Note AI',
      tone: 'indigo',
      actionLabel: 'Open note',
      to: `/notes/${noteToSummarize.id}`,
    });
  }

  if (input.localModelStatus === 'downloadable' && recommendations.length < 4) {
    recommendations.push({
      id: 'prepare-local-ai',
      title: 'Enable on-device Gemini Nano',
      reason: 'Your browser supports local AI for private, offline-ready summaries and explanations.',
      tag: 'Hybrid AI',
      tone: 'emerald',
      actionLabel: 'Configure AI',
      to: '/settings',
    });
  }

  // 7-day real activity series
  const activityByDay = new Map<string, number>();
  const bump = (ts: number | null | undefined) => {
    if (!ts) return;
    const key = toISODate(ts);
    activityByDay.set(key, (activityByDay.get(key) ?? 0) + 1);
  };

  for (const h of input.aiHistory) bump(h.createdAt);
  for (const a of input.quizAttempts) bump(a.completedAt);
  for (const r of input.flashcardReviews) bump(r.reviewedAt);
  for (const s of studySessions) if (s.completed) bump(s.completedAt ?? s.updatedAt);
  for (const s of summaries) bump(s.createdAt);
  for (const n of notes) bump(n.updatedAt);

  const dayFormatter = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
  const weeklyActivity: WeeklyActivityDay[] = [];
  const baseDate = new Date(`${input.todayISO}T12:00:00`);
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(baseDate);
    d.setDate(baseDate.getDate() - offset);
    const iso = toISODate(d.getTime());
    weeklyActivity.push({
      dateISO: iso,
      label: dayFormatter.format(d),
      count: activityByDay.get(iso) ?? 0,
    });
  }

  const recentQuizScores = [...input.quizAttempts]
    .sort((a, b) => a.completedAt - b.completedAt)
    .slice(-6)
    .map((a) => ({
      id: a.id,
      title: a.quizTitle,
      score: a.score,
      completedAt: a.completedAt,
    }));

  return {
    isFirstTimeEmpty,
    metrics: {
      totalCourses: courses.length,
      importedDocuments: documents.length,
      summariesGenerated,
      aiSummaryRuns,
      quizzesCompleted,
      averageQuizScore,
      flashcardsLearned: learnedCount,
      totalFlashcards: flashcards.length,
      overallProgress,
      notesCount: notes.length,
      pendingTasksCount,
      completedSessionsCount,
    },
    continueCourses,
    recentItems,
    todayActivities,
    recommendations: recommendations.slice(0, 4),
    weeklyActivity,
    recentQuizScores,
    flashcardBreakdown: {
      newCount,
      learningCount,
      learnedCount,
      dueCount,
    },
  };
}
