import { Loader2 } from 'lucide-react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from './authContext';

function Splash() {
  return (
    <div className="flex h-full items-center justify-center bg-[var(--bg-app)] text-slate-500 dark:text-slate-400" role="status">
      <Loader2 className="animate-spin text-indigo-600 dark:text-indigo-400" size={22} aria-label="Loading" />
    </div>
  );
}

/** Signed-out users go to /login. */
export function RequireAuth() {
  const { user, loading } = useAuth();
  if (loading) return <Splash />;
  return user ? <Outlet /> : <Navigate to="/login" replace />;
}

/** Signed-in users skip the login and register pages. */
export function PublicOnly() {
  const { user, loading } = useAuth();
  if (loading) return <Splash />;
  return user ? <Navigate to="/" replace /> : <Outlet />;
}
