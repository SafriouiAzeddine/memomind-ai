import { useLiveQuery } from 'dexie-react-hooks';
import { useAuth } from '../features/auth/authContext';
import { db, type LocalAIHistory } from '../services/database/db';

export function useAIHistory(limitCount = 50): LocalAIHistory[] {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const rows = useLiveQuery(async () => {
    if (!uid) return [] as LocalAIHistory[];
    const list = await db.aiHistory.where('userId').equals(uid).toArray();
    return list.sort((a, b) => b.createdAt - a.createdAt).slice(0, limitCount);
  }, [uid, limitCount]);
  return rows ?? [];
}
