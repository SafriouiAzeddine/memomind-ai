import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { MemoMindDatabase } from '../src/services/database/db';
import { buildDashboardViewModel, getGreeting } from '../src/services/learning/dashboardService';

describe('buildDashboardViewModel', () => {
  const todayISO = '2026-11-30';
  const now = new Date('2026-11-30T10:00:00Z').getTime();

  it('detects first-time empty state when user has no courses, notes, or tasks', () => {
    const view = buildDashboardViewModel({
      courses: [],
      documents: [],
      summaries: [],
      quizAttempts: [],
      flashcards: [],
      flashcardReviews: [],
      studyPlans: [],
      studySessions: [],
      notes: [],
      tasks: [],
      aiHistory: [],
      localModelStatus: 'unsupported-browser',
      now,
      todayISO,
    });

    expect(view.isFirstTimeEmpty).toBe(true);
    expect(view.metrics.totalCourses).toBe(0);
    expect(view.metrics.overallProgress).toBe(0);
    expect(view.weeklyActivity).toHaveLength(7);
  });

  it('computes real metrics, today activities, weekly activity, and data-driven recommendations', () => {
    const view = buildDashboardViewModel({
      courses: [
        {
          id: 'c1',
          userId: 'u1',
          title: 'Algorithms & Data Structures',
          description: 'Graphs, DP, and complexity',
          color: 'indigo',
          progress: 60,
          createdAt: now - 86400000,
          updatedAt: now - 3600000,
          lastOpenedAt: now - 1800000,
          version: 1,
          syncStatus: 'pending',
        },
      ],
      documents: [
        {
          id: 'd1',
          userId: 'u1',
          courseId: 'c1',
          title: 'Lecture 4: Shortest Paths',
          fileName: 'lecture4.pdf',
          format: 'pdf',
          fileSize: 12000,
          pageCount: 18,
          charCount: 5400,
          extractedText: 'Dijkstra algorithm...',
          chapters: [],
          status: 'ready',
          createdAt: now - 50000,
          updatedAt: now - 50000,
          lastOpenedAt: now - 50000,
          version: 1,
          syncStatus: 'pending',
        },
      ],
      summaries: [],
      quizAttempts: [
        {
          id: 'qa1',
          userId: 'u1',
          quizId: 'q1',
          courseId: 'c1',
          quizTitle: 'Graph Traversal Quiz',
          score: 62,
          correctCount: 5,
          totalQuestions: 8,
          durationSeconds: 180,
          weakTopics: ['Bellman-Ford'],
          answers: {},
          completedAt: now - 10000,
          syncStatus: 'pending',
        },
      ],
      flashcards: [
        {
          id: 'f1',
          userId: 'u1',
          courseId: 'c1',
          documentId: 'd1',
          front: 'Time complexity of Dijkstra with binary heap?',
          back: 'O((V + E) log V)',
          topic: 'Graphs',
          difficulty: 'medium',
          status: 'learned',
          easeFactor: 2.5,
          intervalDays: 6,
          repetitions: 3,
          nextReviewAt: now + 86400000,
          lastReviewedAt: now - 10000,
          createdAt: now - 50000,
          updatedAt: now - 10000,
          syncStatus: 'pending',
        },
        {
          id: 'f2',
          userId: 'u1',
          courseId: 'c1',
          documentId: 'd1',
          front: 'When does Bellman-Ford work where Dijkstra fails?',
          back: 'Negative edge weights',
          topic: 'Graphs',
          difficulty: 'medium',
          status: 'learning',
          easeFactor: 2.3,
          intervalDays: 1,
          repetitions: 1,
          nextReviewAt: now - 1000, // due now
          lastReviewedAt: now - 86400000,
          createdAt: now - 50000,
          updatedAt: now - 50000,
          syncStatus: 'pending',
        },
      ],
      flashcardReviews: [{ id: 'r1', userId: 'u1', flashcardId: 'f1', rating: 'easy', reviewedAt: now - 10000 }],
      studyPlans: [],
      studySessions: [
        {
          id: 's1',
          userId: 'u1',
          planId: null,
          courseId: 'c1',
          courseName: 'Algorithms & Data Structures',
          title: 'Review Lecture 4 slides',
          kind: 'reading',
          scheduledDate: todayISO,
          estimatedMinutes: 30,
          completed: false,
          completedAt: null,
          createdAt: now - 5000,
          updatedAt: now - 5000,
          syncStatus: 'pending',
        },
      ],
      notes: [],
      tasks: [],
      aiHistory: [],
      localModelStatus: 'available',
      now,
      todayISO,
    });

    expect(view.isFirstTimeEmpty).toBe(false);
    expect(view.metrics.totalCourses).toBe(1);
    expect(view.metrics.importedDocuments).toBe(1);
    expect(view.metrics.quizzesCompleted).toBe(1);
    expect(view.metrics.averageQuizScore).toBe(62);
    expect(view.metrics.flashcardsLearned).toBe(1);
    expect(view.metrics.totalFlashcards).toBe(2);
    expect(view.metrics.overallProgress).toBe(60);

    expect(view.continueCourses[0].documentCount).toBe(1);
    expect(view.todayActivities).toHaveLength(1);
    expect(view.todayActivities[0].estimatedMinutes).toBe(30);

    const recIds = view.recommendations.map((r) => r.id);
    expect(recIds).toContain('weak-quiz-qa1');
    expect(recIds).toContain('due-flashcards');
    expect(recIds).toContain('summarize-doc-d1');

    const todayBar = view.weeklyActivity.find((d) => d.dateISO === todayISO);
    expect(todayBar?.count).toBeGreaterThanOrEqual(2);
  });

  it('stores and reads v2 learning tables in Dexie', async () => {
    const testDb = new MemoMindDatabase('dashboard-v2-test');
    await testDb.courses.add({
      id: 'c-db',
      userId: 'u1',
      title: 'Linear Algebra',
      description: 'Eigenvalues and SVD',
      color: 'teal',
      progress: 40,
      createdAt: 100,
      updatedAt: 100,
      lastOpenedAt: 100,
      version: 1,
      syncStatus: 'pending',
    });
    const list = await testDb.courses.where('userId').equals('u1').toArray();
    expect(list).toHaveLength(1);
    expect(list[0].title).toBe('Linear Algebra');
  });

  it('returns appropriate greeting based on hour', () => {
    expect(getGreeting(new Date('2026-11-30T09:00:00').getTime())).toBe('Good morning');
    expect(getGreeting(new Date('2026-11-30T14:00:00').getTime())).toBe('Good afternoon');
    expect(getGreeting(new Date('2026-11-30T20:00:00').getTime())).toBe('Good evening');
  });
});
