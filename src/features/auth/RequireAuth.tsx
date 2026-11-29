import { Loader2 } from 'lucide-react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from './authContext';

function Splash() {
  return (
    <div className="flex h-full items-center justify-center text-slate-500" role="status">
      <Loader2 className="animate-spin" size={20} aria-label="Loading" />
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
