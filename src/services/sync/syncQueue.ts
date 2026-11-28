import type { MemoMindDB } from '../database/db';
import type { QueueEntry, SyncEntity } from '../../types/models';

const keyOf = (entity: SyncEntity, id: string) => `${entity}:${id}`;

/**
 * Add (or refresh) the pending push for a record. Coalesces by key: ten edits to one note
 * produce ONE queue entry, which is how we avoid duplicated sync operations.
 * Call inside the same Dexie transaction as the data write (include db.syncQueue in the tx).
 */
export async function enqueue(db: MemoMindDB, entity: SyncEntity, entityId: string, now = Date.now()): Promise<void> {
  const key = keyOf(entity, entityId);
  const existing = await db.syncQueue.where('key').equals(key).first();
  if (existing?.seq !== undefined) {
    await db.syncQueue.update(existing.seq, { enqueuedAt: now });
  } else {
    await db.syncQueue.add({ key, entity, entityId, enqueuedAt: now, attempts: 0, lastError: null });
  }
}

export const listPending = (db: MemoMindDB): Promise<QueueEntry[]> => db.syncQueue.orderBy('seq').toArray();

export const pendingCount = (db: MemoMindDB): Promise<number> => db.syncQueue.count();

export async function removeEntry(db: MemoMindDB, entry: QueueEntry): Promise<void> {
  if (entry.seq !== undefined) await db.syncQueue.delete(entry.seq);
}

export async function markFailed(db: MemoMindDB, entry: QueueEntry, error: unknown): Promise<void> {
  if (entry.seq === undefined) return;
  await db.syncQueue.update(entry.seq, {
    attempts: entry.attempts + 1,
    lastError: error instanceof Error ? error.message : String(error),
  });
}
