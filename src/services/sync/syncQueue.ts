import type { MemoMindDatabase, SyncEntity, SyncQueueEntry } from '../database/db';

export const queueKey = (userId: string, entity: SyncEntity, entityId: string) => `${userId}:${entity}:${entityId}`;

/**
 * Add (or refresh) the pending push for a record. Coalesces by key: ten edits to one note
 * make ONE queue entry, which is how duplicated sync operations are avoided.
 * Call inside the same Dexie transaction as the data write (include database.syncQueue in it).
 */
export async function enqueue(
  database: MemoMindDatabase,
  userId: string,
  entity: SyncEntity,
  entityId: string,
  now = Date.now(),
): Promise<void> {
  const key = queueKey(userId, entity, entityId);
  const existing = await database.syncQueue.where('key').equals(key).first();
  if (existing?.seq !== undefined) {
    await database.syncQueue.update(existing.seq, { enqueuedAt: now });
  } else {
    await database.syncQueue.add({ key, userId, entity, entityId, enqueuedAt: now, attempts: 0, lastError: null });
  }
}

export const listPending = (database: MemoMindDatabase, userId: string): Promise<SyncQueueEntry[]> =>
  database.syncQueue.where('userId').equals(userId).sortBy('seq');

export const pendingCount = (database: MemoMindDatabase, userId: string): Promise<number> =>
  database.syncQueue.where('userId').equals(userId).count();

export async function removeEntry(database: MemoMindDatabase, entry: SyncQueueEntry): Promise<void> {
  if (entry.seq !== undefined) await database.syncQueue.delete(entry.seq);
}

export async function markFailed(database: MemoMindDatabase, entry: SyncQueueEntry, error: unknown): Promise<void> {
  if (entry.seq === undefined) return;
  await database.syncQueue.update(entry.seq, {
    attempts: entry.attempts + 1,
    lastError: error instanceof Error ? error.message : String(error),
  });
}
