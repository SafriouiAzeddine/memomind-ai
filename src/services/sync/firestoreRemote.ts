import { collection, doc, getDocs, getFirestore, limit, orderBy, query, runTransaction, serverTimestamp, Timestamp, where, writeBatch } from 'firebase/firestore';
import { firebaseApp } from '../firebase/app';
import type { SyncEntity } from '../database/db';
import { PULL_PAGE_SIZE, type CommitResult, type HistoryPayload, type RemoteDoc, type RemoteFields, type RemoteStore } from './syncService';

const COLLECTION: Record<SyncEntity, string> = {
  note: 'notes',
  task: 'tasks',
  course: 'courses',
  document: 'documents',
};

/**
 * Firestore layout: users/{uid}/notes/{id}, users/{uid}/tasks/{id}, users/{uid}/ai_history/{id}.
 * Each synced doc holds the record fields + `version` + `serverUpdatedAt` (server timestamp).
 * Writes are transactions (compare-and-set on `version`); they need a connection and fail offline,
 * which is intended: IndexedDB stays the source of truth until a push succeeds.
 */
export function createFirestoreRemote(uid: string): RemoteStore {
  const fs = getFirestore(firebaseApp);
  const col = (name: string) => collection(fs, 'users', uid, name);

  const toDoc = (id: string, raw: Record<string, unknown>): RemoteDoc => {
    const { version, serverUpdatedAt, ...rest } = raw;
    const data: RemoteFields = {
      ...rest,
      updatedAt: typeof rest.updatedAt === 'number' ? rest.updatedAt : 0,
      deletedAt: typeof rest.deletedAt === 'number' ? rest.deletedAt : null,
    };
    return {
      id,
      version: typeof version === 'number' ? version : 0,
      serverUpdatedAtMs: serverUpdatedAt instanceof Timestamp ? serverUpdatedAt.toMillis() : 0,
      data,
    };
  };

  return {
    async commit(entity, id, data, expectedVersion, newVersion): Promise<CommitResult> {
      const ref = doc(col(COLLECTION[entity]), id);
      return runTransaction(fs, async (tx) => {
        const snap = await tx.get(ref);
        const current = snap.exists() ? ((snap.data().version as number | undefined) ?? 0) : 0;
        if (current !== expectedVersion) return { ok: false as const, remote: toDoc(id, snap.data() ?? {}) };
        tx.set(ref, { ...data, version: newVersion, serverUpdatedAt: serverTimestamp() });
        return { ok: true as const };
      });
    },

    async pullSince(entity, cursorMs) {
      const base = col(COLLECTION[entity]);
      const q =
        cursorMs === null
          ? query(base, orderBy('serverUpdatedAt'), limit(PULL_PAGE_SIZE))
          : query(base, where('serverUpdatedAt', '>=', Timestamp.fromMillis(cursorMs)), orderBy('serverUpdatedAt'), limit(PULL_PAGE_SIZE));
      const snap = await getDocs(q);
      const docs = snap.docs.map((d) => toDoc(d.id, d.data()));
      const last = docs.length ? Math.max(...docs.map((d) => d.serverUpdatedAtMs)) : cursorMs;
      return { docs, cursorMs: last };
    },

    async pushHistory(records: HistoryPayload[]) {
      for (let i = 0; i < records.length; i += 400) {
        const batch = writeBatch(fs);
        for (const r of records.slice(i, i + 400)) batch.set(doc(col('ai_history'), r.id), r);
        await batch.commit();
      }
    },
  };
}
