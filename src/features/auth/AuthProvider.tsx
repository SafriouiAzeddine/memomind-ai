import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { User } from 'firebase/auth';
import { startSync, stopSync } from '../../services/sync/syncManager';
import { AuthContext } from './authContext';
import { subscribeToAuth } from './authService';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(
    () =>
      subscribeToAuth((next) => {
        setUser(next);
        setLoading(false);
      }),
    [],
  );

  // Sync right after sign-in (and when the saved session is restored); stop on sign-out.
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!uid) return;
    startSync(uid);
    return () => stopSync();
  }, [uid]);

  const value = useMemo(() => ({ user, loading }), [user, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
