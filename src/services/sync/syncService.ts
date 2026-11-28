import type { Table } from 'dexie';
import type { MemoMindDB } from '../database/db';
import type { LocalSyncFields, Note, NoteData, QueueEntry, SyncEntity, Task, TaskData } from '../../types/models';
import { resolveNoteConflict, resolveTaskConflict } from './conflictResolver';
import { enqueue, listPending, markFailed, removeEntry } from './syncQueue';

export interface RemoteDoc<T> {
  id: string;
  /** Server-side revision, incremented on every accepted write. */
  rev: number;
  serverUpdatedAtMs: number;
  data: T;
}
export type CommitResult<T> = { ok: true; rev: number } | { ok: false; remote: RemoteDoc<T> };

/** Abstraction over Firestore so the sync logic is testable without a backend. */
export interface RemoteStore {
  /** Compare-and-set: writes only if the server rev equals expectedRev (0 = must not exist). */
  commit<T extends NoteData | TaskData>(entity: SyncEntity, id: string, data: T, expectedRev: number): Promise<CommitResult<T>>;
  /** Docs changed at or after cursorMs (inclusive: re-delivery is harmless, apply is idempotent). */
  pullSince<T extends NoteData | TaskData>(
    entity: SyncEntity,
    cursorMs: number | null,
  ): Promise<{ docs: RemoteDoc<T>[]; cursorMs: number | null }>;
}

export interface SyncResult {
  pushed: number;
  pulled: number;
  conflicts: number;
  errors: number;
  /** Not run: offline, or another tab holds the sync lock. */
  skipped: boolean;
}

export interface SyncOptions {
  isOnline?: () => boolean;
  now?: () => number;
  newId?: () => string;
}

interface Adapter<T extends NoteData | TaskData, L extends T & LocalSyncFields> {
  entity: SyncEntity;
  table: Table<L, string>;
  strip: (l: L) => T;
  hydrate: (d: T, s: LocalSyncFields) => L;
  /** merged = what both sides converge to; extra = an additional record to create (conflict copy). */
  resolve: (local: T, remote: T) => { merged: T; extra: T | null };
}

const MAX_CONFLICT_ROUNDS = 3;

export function createSyncService(db: MemoMindDB, remote: RemoteStore, opts: SyncOptions = {}) {
  const isOnline = opts.isOnline ?? (() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const now = opts.now ?? (() => Date.now());
  const newId = opts.newId ?? (() => crypto.randomUUID());

  const strip = <L extends LocalSyncFields>(l: L): Omit<L, keyof LocalSyncFields> => {
    const { localVersion: _a, baseRev: _b, syncState: _c, ...rest } = l;
    return rest;
  };

  const noteAdapter: Adapter<NoteData, Note> = {
    entity: 'note',
    table: db.notes,
    strip: (l) => strip(l) as NoteData,
    hydrate: (d, s) => ({ ...d, ...s }),
    resolve: (local, rem) => {
      const r = resolveNoteConflict(local, rem, newId, now());
      return { merged: r.merged, extra: r.conflictCopy };
    },
  };
  const taskAdapter: Adapter<TaskData, Task> = {
    entity: 'task',
    table: db.tasks,
    strip: (l) => strip(l) as TaskData,
    hydrate: (d, s) => ({ ...d, ...s }),
    resolve: (local, rem) => ({ merged: resolveTaskConflict(local, rem), extra: null }),
  };

  async function pushOne<T extends NoteData | TaskData, L extends T & LocalSyncFields>(
    a: Adapter<T, L>,
    entry: QueueEntry,
  ): Promise<{ conflicted: boolean }> {
    const local = await a.table.get(entry.entityId);
    if (!local) {
      await removeEntry(db, entry); // purged already
      return { conflicted: false };
    }
    const original = a.strip(local);
    const pushedVersion = local.localVersion;
    let data: T = original;
    let expected = local.baseRev;
    let extra: T | null = null;
    let conflicted = false;
    let newRev = 0;

    for (let round = 0; ; round++) {
      const res = await remote.commit(a.entity, entry.entityId, data, expected);
      if (res.ok) {
        newRev = res.rev;
        break;
      }
      if (round >= MAX_CONFLICT_ROUNDS) throw new Error('Too many consecutive sync conflicts');
      conflicted = true;
      const r = a.resolve(original, res.remote.data as T);
      data = r.merged;
      extra ??= r.extra;
      expected = res.remote.rev;
    }

    await db.transaction('rw', db.notes, db.tasks, db.syncQueue, async () => {
      const cur = await a.table.get(entry.entityId);
      if (cur && cur.localVersion !== pushedVersion) {
        // Edited while the push was in flight: keep it pending, rebased on the new server rev.
        await a.table.put({ ...cur, baseRev: newRev });
        return;
      }
      if (data.deletedAt !== null) {
        await a.table.delete(entry.entityId); // tombstone delivered: purge locally
      } else {
        await a.table.put(a.hydrate(data, { localVersion: cur?.localVersion ?? 1, baseRev: newRev, syncState: 'synced' }));
      }
      await removeEntry(db, entry);
    });

    if (extra) {
      const copy = a.hydrate(extra, { localVersion: 1, baseRev: 0, syncState: 'pending' });
      await db.transaction('rw', db.notes, db.tasks, db.syncQueue, async () => {
        await a.table.put(copy);
        await enqueue(db, a.entity, copy.id, now());
      });
    }
    return { conflicted };
  }

  async function pullEntity<T extends NoteData | TaskData, L extends T & LocalSyncFields>(a: Adapter<T, L>): Promise<number> {
    const cursorKey = `cursor:${a.entity}`;
    const cursor = (await db.syncMeta.get(cursorKey))?.value ?? null;
    const { docs, cursorMs } = await remote.pullSince<T>(a.entity, cursor);
    let applied = 0;
    for (const doc of docs) {
      await db.transaction('rw', db.notes, db.tasks, async () => {
        const local = await a.table.get(doc.id);
        if (!local) {
          if (doc.data.deletedAt === null) {
            await a.table.put(a.hydrate(doc.data, { localVersion: 1, baseRev: doc.rev, syncState: 'synced' }));
            applied++;
          }
          return;
        }
        if (local.baseRev === doc.rev) return; // already have this revision (e.g. our own push)
        if (local.syncState === 'pending') return; // push stage resolves it with compare-and-set
        if (doc.data.deletedAt !== null) await a.table.delete(doc.id);
        else await a.table.put(a.hydrate(doc.data, { localVersion: local.localVersion, baseRev: doc.rev, syncState: 'synced' }));
        applied++;
      });
    }
    if (cursorMs !== null) await db.syncMeta.put({ key: cursorKey, value: cursorMs });
    return applied;
  }

  async function runOnce(): Promise<SyncResult> {
    const result: SyncResult = { pushed: 0, pulled: 0, conflicts: 0, errors: 0, skipped: false };
    for (const entry of await listPending(db)) {
      try {
        const { conflicted } = await (entry.entity === 'note' ? pushOne(noteAdapter, entry) : pushOne(taskAdapter, entry));
        result.pushed++;
        if (conflicted) result.conflicts++;
      } catch (e) {
        result.errors++;
        await markFailed(db, entry, e);
      }
    }
    try {
      result.pulled += await pullEntity(noteAdapter);
      result.pulled += await pullEntity(taskAdapter);
    } catch {
      result.errors++;
    }
    return result;
  }

  /** Cross-tab guard. Falls back to "just run" where Web Locks are unavailable. */
  async function withLock(): Promise<SyncResult> {
    const locks = (globalThis as { navigator?: { locks?: any } }).navigator?.locks;
    const skipped: SyncResult = { pushed: 0, pulled: 0, conflicts: 0, errors: 0, skipped: true };
    if (!locks) return runOnce();
    return (await locks.request('memomind-sync', { ifAvailable: true }, async (lock: unknown) => (lock ? runOnce() : null))) ?? skipped;
  }

  let inflight: Promise<SyncResult> | null = null;

  /** Single-flight: concurrent callers share one run, so the same change is never pushed twice. */
  function syncNow(): Promise<SyncResult> {
    if (!isOnline()) return Promise.resolve({ pushed: 0, pulled: 0, conflicts: 0, errors: 0, skipped: true });
    inflight ??= withLock().finally(() => {
      inflight = null;
    });
    return inflight;
  }

  /** Sync on reconnect and on a timer. Returns a stop function. */
  function startAutoSync(intervalMs = 30_000): () => void {
    const onOnline = () => void syncNow();
    globalThis.addEventListener?.('online', onOnline);
    const timer = setInterval(() => void syncNow(), intervalMs);
    void syncNow();
    return () => {
      globalThis.removeEventListener?.('online', onOnline);
      clearInterval(timer);
    };
  }

  return { syncNow, startAutoSync };
}
