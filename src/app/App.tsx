import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MainLayout } from '../components/layout/MainLayout';
import AIAssistantPage from '../features/ai/AIAssistantPage';
import { AuthProvider } from '../features/auth/AuthProvider';
import LoginPage from '../features/auth/LoginPage';
import RegisterPage from '../features/auth/RegisterPage';
import { PublicOnly, RequireAuth } from '../features/auth/RequireAuth';
import DashboardPage from '../features/dashboard/DashboardPage';
import NoteEditor from '../features/notes/NoteEditor';
import NotesPage from '../features/notes/NotesPage';
import SettingsPage from '../features/settings/SettingsPage';
import TasksPage from '../features/tasks/TasksPage';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<PublicOnly />}>
            <Route path="login" element={<LoginPage />} />
            <Route path="register" element={<RegisterPage />} />
          </Route>

          <Route element={<RequireAuth />}>
            <Route element={<MainLayout />}>
              <Route index element={<DashboardPage />} />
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
      </AuthProvider>
    </BrowserRouter>
  );
}
