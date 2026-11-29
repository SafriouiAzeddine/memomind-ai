import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MainLayout } from '../components/layout/MainLayout';
import { AuthProvider } from '../features/auth/AuthProvider';
import LoginPage from '../features/auth/LoginPage';
import RegisterPage from '../features/auth/RegisterPage';
import { PublicOnly, RequireAuth } from '../features/auth/RequireAuth';
import DashboardPage from '../features/dashboard/DashboardPage';
import NoteEditor from '../features/notes/NoteEditor';
import NotesPage from '../features/notes/NotesPage';

function ComingSoon({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <h1 className="text-xl font-semibold tracking-tight text-slate-900">{title}</h1>
      <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
        <p className="text-sm text-slate-500">{text}</p>
      </div>
    </div>
  );
}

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
              <Route path="categories" element={<NotesPage variant="categories" />} />
              <Route path="tasks" element={<ComingSoon title="Tasks" text="Tasks arrive in the next phase, linked to the notes they come from." />} />
              <Route path="ai" element={<ComingSoon title="AI Assistant" text="The AI assistant will connect here through Firebase AI Logic." />} />
              <Route path="settings" element={<ComingSoon title="Settings" text="Account, theme and AI preferences will live here." />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
