import { useLiveQuery } from 'dexie-react-hooks';
import { getAllNotes } from '../../services/database/noteRepository';
import type { LocalNote } from '../../services/database/db';
import { useAuth } from '../auth/authContext';

/** Notes of the signed-in user, straight from IndexedDB. Re-renders on every local change and every sync pull. */
export function useNotes(): { notes: LocalNote[]; loading: boolean } {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const rows = useLiveQuery(() => (uid ? getAllNotes(uid) : Promise.resolve([] as LocalNote[])), [uid]);
  return { notes: rows ?? [], loading: rows === undefined };
}
