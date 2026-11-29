import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, persistenceReady } from '../../services/firebase/auth';

/** Fires with the restored user at startup (also offline, from the persisted session) and on every change. */
export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function registerUser(email: string, password: string, displayName?: string): Promise<User> {
  await persistenceReady;
  const { user } = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (displayName?.trim()) await updateProfile(user, { displayName: displayName.trim() });
  return user;
}

export async function signIn(email: string, password: string): Promise<User> {
  await persistenceReady;
  const { user } = await signInWithEmailAndPassword(auth, email.trim(), password);
  return user;
}

export const signOutUser = (): Promise<void> => signOut(auth);

export const requestPasswordReset = (email: string): Promise<void> => sendPasswordResetEmail(auth, email.trim());

/** Plain-language messages for Firebase Auth error codes. */
export function authErrorMessage(error: unknown): string {
  const code = (error as { code?: string } | null)?.code ?? '';
  switch (code) {
    case 'auth/invalid-email':
      return 'This email address is not valid.';
    case 'auth/missing-password':
      return 'Enter your password.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email or password is incorrect.';
    case 'auth/email-already-in-use':
      return 'An account already exists with this email. Try signing in.';
    case 'auth/weak-password':
      return 'Choose a password with at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a few minutes, then try again.';
    case 'auth/network-request-failed':
      return 'No Internet connection. You need to be online to sign in the first time.';
    case 'auth/operation-not-allowed':
      return 'Email/password sign-in is not enabled in the Firebase console.';
    default:
      return 'Something went wrong. Please try again.';
  }
}
