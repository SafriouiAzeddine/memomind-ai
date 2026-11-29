import { browserLocalPersistence, getAuth, setPersistence } from 'firebase/auth';
import { firebaseApp } from './app';

export const auth = getAuth(firebaseApp);

/** Keeps the session in the browser (survives closing and reopening it). Awaited before every sign-in. */
export const persistenceReady: Promise<void> = setPersistence(auth, browserLocalPersistence).catch(() => {
  /* keep Firebase's default persistence if this browser refuses */
});

export const getCurrentUserId = (): string | null => auth.currentUser?.uid ?? null;
