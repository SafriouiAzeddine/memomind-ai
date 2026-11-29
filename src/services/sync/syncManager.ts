import { db } from '../database/db';
import { createFirestoreRemote } from './firestoreRemote';
import { createSyncService, type SyncResult } from './syncService';

/**
 * App-wide sync controller. Started after sign-in, stopped on sign-out.
 * Triggers: right after login, when the connection returns, every 30 s, and shortly after a local write.
 */
let session: { userId: string; syncNow: () => Promise<SyncResult>; stop: () => void } | null = null;
let debounce: number | undefined;

export function startSync(userId: string): void {
  if (session?.userId === userId) return;
  stopSync();
  const { syncNow } = createSyncService(db, createFirestoreRemote(userId), userId);
  const onOnline = () => void syncNow();
  window.addEventListener('online', onOnline);
  const interval = window.setInterval(() => void syncNow(), 30_000);
  session = {
    userId,
    syncNow,
    stop: () => {
      window.removeEventListener('online', onOnline);
      window.clearInterval(interval);
    },
  };
  void syncNow();
}

export function stopSync(): void {
  session?.stop();
  session = null;
  window.clearTimeout(debounce);
}

/** Call after a local write. Debounced, and a no-op when signed out or offline. */
export function requestSync(delayMs = 1500): void {
  if (!session) return;
  window.clearTimeout(debounce);
  debounce = window.setTimeout(() => void session?.syncNow(), delayMs);
}

export function syncNowManually(): Promise<SyncResult> | undefined {
  return session?.syncNow();
}
