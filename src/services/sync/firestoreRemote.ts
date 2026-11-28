import { getFirestore, collection, doc, getDocs, orderBy, query, runTransaction, serverTimestamp, Timestamp, where } from 'firebase/firestore';
import { firebaseApp } from '../firebase/app';
import type { NoteData, SyncEntity, TaskData } from '../../types/models';
import type { CommitResult, RemoteDoc, RemoteStore } from './syncService';

const COLLECTION: Record<SyncEntity, string> = { note: 'notes', task: 'tasks' };

/**
 * Firestore layout: users/{uid}/notes/{id} and users/{uid}/tasks/{id}.
 * Each doc holds the record fields + `rev` (server revision) + `serverUpdatedAt` (server timestamp).
 * Writes use transactions (compare-and-set on `rev`), which require a connection and fail offline,
 * which is exactly what we want: IndexedDB stays the source of truth until the push succeeds.
 */
export function createFirestoreRemote(uid: string): RemoteStore {
  const fs = getFirestore(firebaseApp);
  const col = (e: SyncEntity) => collection(fs, 'users', uid, COLLECTION[e]);

  const toRemote = <T extends NoteData | TaskData>(id: string, raw: Record<string, any>): RemoteDoc<T> => {
    const { rev, serverUpdatedAt, ...data } = raw;
    return {
      id,
      rev: typeof rev === 'number' ? rev : 0,
      serverUpdatedAtMs: serverUpdatedAt?.toMillis?.() ?? 0,
      data: { ...data, id } as T,
    };
  };

  return {
    async commit<T extends NoteData | TaskData>(entity: SyncEntity, id: string, data: T, expectedRev: number): Promise<CommitResult<T>> {
      const ref = doc(col(entity), id);
      return runTransaction(fs, async (tx) => {
        const snap = await tx.get(ref);
        const currentRev = snap.exists() ? ((snap.data().rev as number | undefined) ?? 0) : 0;
        if (currentRev !== expectedRev) return { ok: false as const, remote: toRemote<T>(id, snap.data() ?? {}) };
        const rev = currentRev + 1;
        tx.set(ref, { ...data, rev, serverUpdatedAt: serverTimestamp() });
        return { ok: true as const, rev };
      });
    },

    async pullSince<T extends NoteData | TaskData>(entity: SyncEntity, cursorMs: number | null) {
      const q =
        cursorMs === null
          ? query(col(entity), orderBy('serverUpdatedAt'))
          : query(col(entity), where('serverUpdatedAt', '>=', Timestamp.fromMillis(cursorMs)), orderBy('serverUpdatedAt'));
      const snap = await getDocs(q);
      const docs = snap.docs.map((d) => toRemote<T>(d.id, d.data()));
      const last = docs.length ? Math.max(...docs.map((d) => d.serverUpdatedAtMs)) : cursorMs;
      return { docs, cursorMs: last };
    },
  };
}
