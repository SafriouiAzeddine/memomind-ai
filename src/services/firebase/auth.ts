import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, sendPasswordResetEmail, onAuthStateChanged } from 'firebase/auth';
import { firebaseApp } from './app';

export const auth = getAuth(firebaseApp);
export const register = (e: string, p: string) => createUserWithEmailAndPassword(auth, e, p);
export const login = (e: string, p: string) => signInWithEmailAndPassword(auth, e, p);
export const logout = () => signOut(auth);
export const resetPassword = (e: string) => sendPasswordResetEmail(auth, e);
export { onAuthStateChanged };