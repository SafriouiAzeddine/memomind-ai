import { useCallback, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useAuth } from '../features/auth/authContext';
import { toggleTaskDone } from '../features/tasks/taskService';
import { db } from '../services/database/db';
import { buildDashboardViewModel, type TodayPlanActivity } from '../services/learning/dashboardService';
import { useLocalAIState } from './useLocalAI';

export function useDashboardData() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const localAI = useLocalAIState();
  const [todayISO] = useState(() => new Date().toISOString().slice(0, 10));
  const [clockNow] = useState(() => Date.now());

  const snapshot = useLiveQuery(async () => {
    if (!uid) return null;
    const [
      courses,
      documents,
      summaries,
      quizAttempts,
      flashcards,
      flashcardReviews,
      studyPlans,
      studySessions,
      notes,
      tasks,
      aiHistory,
    ] = await Promise.all([
      db.courses.where('userId').equals(uid).toArray(),
      db.documents.where('userId').equals(uid).toArray(),
      db.summaries.where('userId').equals(uid).toArray(),
      db.quizAttempts.where('userId').equals(uid).toArray(),
      db.flashcards.where('userId').equals(uid).toArray(),
      db.flashcardReviews.where('userId').equals(uid).toArray(),
      db.studyPlans.where('userId').equals(uid).toArray(),
      db.studySessions.where('userId').equals(uid).toArray(),
      db.notes.where('userId').equals(uid).toArray(),
      db.tasks.where('userId').equals(uid).toArray(),
      db.aiHistory.where('userId').equals(uid).toArray(),
    ]);

    return {
      courses,
      documents,
      summaries,
      quizAttempts,
      flashcards,
      flashcardReviews,
      studyPlans,
      studySessions,
      notes,
      tasks,
      aiHistory,
    };
  }, [uid]);

  const view = useMemo(() => {
    if (!snapshot) return null;
    return buildDashboardViewModel({
      ...snapshot,
      localModelStatus: localAI.status,
      now: clockNow,
      todayISO,
    });
  }, [snapshot, localAI.status, clockNow, todayISO]);

  const toggleTodayActivity = useCallback(async (activity: TodayPlanActivity) => {
    if (activity.sourceKind === 'task') {
      await toggleTaskDone(activity.id, activity.completed ? 'done' : 'todo');
      return;
    }
    const existing = await db.studySessions.get(activity.id);
    if (!existing) return;
    const completed = !existing.completed;
    await db.studySessions.put({
      ...existing,
      completed,
      completedAt: completed ? Date.now() : null,
      updatedAt: Date.now(),
      syncStatus: 'pending',
    });
  }, []);

  return {
    loading: snapshot === undefined,
    view,
    todayISO,
    toggleTodayActivity,
  };
}
