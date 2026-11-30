import { useMemo } from 'react';
import { CardSkeleton, Skeleton } from '../../components/ui/Skeleton';
import { useAISettings } from '../../hooks/useAISettings';
import { useDashboardData } from '../../hooks/useDashboardData';
import { useLocalAIState } from '../../hooks/useLocalAI';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { describeExecutionScenario } from '../../services/ai/aiService';
import { LocalAIPanel } from '../ai/LocalAIPanel';
import { useAuth } from '../auth/authContext';
import { ContinueLearningSection } from './components/ContinueLearningSection';
import { DashboardEmptyState } from './components/DashboardEmptyState';
import { DashboardHeader } from './components/DashboardHeader';
import { DashboardStats } from './components/DashboardStats';
import { LearningAnalyticsSection } from './components/LearningAnalyticsSection';
import { QuickActionsSection } from './components/QuickActionsSection';
import { RecommendationsSection } from './components/RecommendationsSection';
import { TodaysStudyPlanSection } from './components/TodaysStudyPlanSection';

export default function DashboardPage() {
  const { user } = useAuth();
  const online = useOnlineStatus();
  const localAI = useLocalAIState();
  const { settings } = useAISettings();
  const scenario = useMemo(() => describeExecutionScenario(localAI, online, settings), [localAI, online, settings]);

  const { loading, view, toggleTodayActivity } = useDashboardData();

  if (loading || !view) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-8 w-80" />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <CardSkeleton />
            <CardSkeleton />
          </div>
          <div className="space-y-6 lg:col-span-4">
            <CardSkeleton />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <DashboardHeader
        displayName={user?.displayName}
        email={user?.email}
        scenario={scenario}
        hasCourses={view.metrics.totalCourses > 0}
      />

      {view.isFirstTimeEmpty ? (
        <div className="space-y-6">
          <DashboardEmptyState />
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <QuickActionsSection />
            </div>
            <div className="lg:col-span-5">
              <LocalAIPanel />
            </div>
          </div>
        </div>
      ) : (
        <>
          <DashboardStats metrics={view.metrics} />

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-8">
              <ContinueLearningSection courses={view.continueCourses} recentItems={view.recentItems} />

              <TodaysStudyPlanSection activities={view.todayActivities} onToggle={(a) => void toggleTodayActivity(a)} />

              <LearningAnalyticsSection
                weeklyActivity={view.weeklyActivity}
                recentQuizScores={view.recentQuizScores}
                flashcardBreakdown={view.flashcardBreakdown}
                courses={view.continueCourses}
                completedSessionsCount={view.metrics.completedSessionsCount}
              />
            </div>

            <div className="space-y-6 lg:col-span-4">
              <QuickActionsSection />
              <RecommendationsSection recommendations={view.recommendations} />
              <LocalAIPanel />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
