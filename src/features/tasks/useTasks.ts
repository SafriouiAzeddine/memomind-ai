import { useLiveQuery } from 'dexie-react-hooks';
import type { LocalTask } from '../../services/database/db';
import { getAllTasks } from '../../services/database/taskRepository';
import { useAuth } from '../auth/authContext';

export function useTasks(): { tasks: LocalTask[]; loading: boolean } {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const rows = useLiveQuery(() => (uid ? getAllTasks(uid) : Promise.resolve([] as LocalTask[])), [uid]);
  return { tasks: rows ?? [], loading: rows === undefined };
}
