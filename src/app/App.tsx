import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MainLayout } from '../components/layout/MainLayout';
import { CardSkeleton } from '../components/ui/Skeleton';
import { ToastProvider } from '../components/ui/Toast';
import { AuthProvider } from '../features/auth/AuthProvider';
import { PublicOnly, RequireAuth } from '../features/auth/RequireAuth';

const LoginPage = lazy(() => import('../features/auth/LoginPage'));
const RegisterPage = lazy(() => import('../features/auth/RegisterPage'));
const DashboardPage = lazy(() => import('../features/dashboard/DashboardPage'));
const NotesPage = lazy(() => import('../features/notes/NotesPage'));
const NoteEditor = lazy(() => import('../features/notes/NoteEditor'));
const TasksPage = lazy(() => import('../features/tasks/TasksPage'));
const AIAssistantPage = lazy(() => import('../features/ai/AIAssistantPage'));
const SettingsPage = lazy(() => import('../features/settings/SettingsPage'));
const CoursesPage = lazy(() => import('../features/courses/CoursesPage'));
const CourseDetailPage = lazy(() => import('../features/courses/CourseDetailPage'));
const DocumentsPage = lazy(() => import('../features/documents/DocumentsPage'));
const DocumentWorkspacePage = lazy(() => import('../features/documents/DocumentWorkspacePage'));
const ModuleScaffoldPage = lazy(() => import('../features/learning/ModuleScaffoldPage'));

function PageFallback() {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <AuthProvider>
          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route element={<PublicOnly />}>
                <Route path="login" element={<LoginPage />} />
                <Route path="register" element={<RegisterPage />} />
              </Route>

              <Route element={<RequireAuth />}>
                <Route element={<MainLayout />}>
                  <Route index element={<DashboardPage />} />
                  <Route path="courses" element={<CoursesPage />} />
                  <Route path="courses/:courseId" element={<CourseDetailPage />} />
                  <Route path="documents" element={<DocumentsPage />} />
                  <Route path="documents/:documentId" element={<DocumentWorkspacePage />} />
                  <Route path="summaries" element={<ModuleScaffoldPage moduleId="summaries" />} />
                  <Route path="quizzes" element={<ModuleScaffoldPage moduleId="quizzes" />} />
                  <Route path="flashcards" element={<ModuleScaffoldPage moduleId="flashcards" />} />
                  <Route path="planner" element={<ModuleScaffoldPage moduleId="planner" />} />
                  <Route path="progress" element={<ModuleScaffoldPage moduleId="progress" />} />

                  <Route path="notes" element={<NotesPage variant="all" />} />
                  <Route path="notes/new" element={<NoteEditor />} />
                  <Route path="notes/:id" element={<NoteEditor />} />
                  <Route path="favorites" element={<NotesPage variant="favorites" />} />
                  <Route path="folders" element={<NotesPage variant="folders" />} />
                  <Route path="categories" element={<NotesPage variant="categories" />} />
                  <Route path="tasks" element={<TasksPage />} />
                  <Route path="ai" element={<AIAssistantPage />} />
                  <Route path="settings" element={<SettingsPage />} />
                </Route>
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </BrowserRouter>
    </ToastProvider>
  );
}
