import { z } from 'zod';
import type { LocalNote, LocalTask, MemoMindDatabase, NoteVersion, SyncEntity, SyncQueueEntry, SyncStatus } from '../database/db';
import type { Course, CourseDocument } from '../../types/learning';
import { MAX_VERSIONS_PER_NOTE, resolveConflict } from './conflictResolver';
import { listPending, markFailed, removeEntry } from './syncQueue';

/* ------------------------------------------------------------------ remote contract */

export type RemoteFields = { updatedAt: number; deletedAt: number | null; [key: string]: unknown };

export interface RemoteDoc {
  id: string;
  version: number;
  serverUpdatedAtMs: number;
  data: RemoteFields;
}
export type CommitResult = { ok: true } | { ok: false; remote: RemoteDoc };

export interface HistoryPayload {
  id: string;
  taskType: string;
  source: string;
  createdAt: number;
  durationMs: number;
  inputChars: number;
  noteId: string | null;
}

export const PULL_PAGE_SIZE = 500;

/** Abstraction over Firestore so the sync logic can be tested without a backend. */
export interface RemoteStore {
  /** Compare-and-set: writes only if the server version equals expectedVersion (0 = document absent). */
  commit(entity: SyncEntity, id: string, data: RemoteFields, expectedVersion: number, newVersion: number): Promise<CommitResult>;
  /** Documents changed at or after cursorMs. Inclusive on purpose: re-delivery is harmless. */
  pullSince(entity: SyncEntity, cursorMs: number | null): Promise<{ docs: RemoteDoc[]; cursorMs: number | null }>;
  pushHistory(records: HistoryPayload[]): Promise<void>;
}

/* ------------------------------------------------------------------ observable status (for the header badge) */

export interface SyncStatusState {
  syncing: boolean;
  lastSyncAt: number | null;
  lastError: string | null;
}
let status: SyncStatusState = { syncing: false, lastSyncAt: null, lastError: null };
const listeners = new Set<() => void>();
const setStatus = (patch: Partial<SyncStatusState>) => {
  status = { ...status, ...patch };
  listeners.forEach((l) => l());
};
export const syncStatusStore = {
  get: (): SyncStatusState => status,
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

/* ------------------------------------------------------------------ remote -> local mapping */

const noteSchema = z.object({
  title: z.string().default(''),
  content: z.string().default(''),
  folder: z.string().default(''),
  category: z.string().default(''),
  tags: z.array(z.string()).default([]),
  isFavorite: z.boolean().default(false),
  createdAt: z.number().default(0),
  updatedAt: z.number().default(0),
  deletedAt: z.number().nullable().default(null),
});

const taskSchema = z.object({
  title: z.string().default(''),
  noteId: z.string().nullable().default(null),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  status: z.enum(['todo', 'in_progress', 'done']).default('todo'),
  dueDate: z.string().nullable().default(null),
  createdAt: z.number().default(0),
  updatedAt: z.number().default(0),
  deletedAt: z.number().nullable().default(null),
});

const courseSchema = z.object({
  title: z.string().default(''),
  description: z.string().default(''),
  subject: z.string().optional(),
  color: z.enum(['indigo', 'violet', 'teal', 'emerald', 'amber', 'rose']).default('indigo'),
  progress: z.number().default(0),
  createdAt: z.number().default(0),
  updatedAt: z.number().default(0),
  lastOpenedAt: z.number().default(0),
  deletedAt: z.number().nullable().default(null),
});

const documentSchema = z.object({
  courseId: z.string().default(''),
  title: z.string().default(''),
  fileName: z.string().default(''),
  format: z.enum(['pdf', 'txt', 'md']).default('txt'),
  fileSize: z.number().default(0),
  pageCount: z.number().default(1),
  charCount: z.number().default(0),
  textPreview: z.string().default(''),
  chapters: z
    .array(
      z.object({
        title: z.string(),
        pageStart: z.number(),
        pageEnd: z.number().optional(),
      }),
    )
    .default([]),
  status: z.enum(['queued', 'extracting', 'ready', 'error']).default('ready'),
  createdAt: z.number().default(0),
  updatedAt: z.number().default(0),
  lastOpenedAt: z.number().default(0),
  deletedAt: z.number().nullable().default(null),
});

interface SyncRow {
  id: string;
  userId: string;
  updatedAt: number;
  version: number;
  baseVersion?: number;
  syncStatus: SyncStatus;
  deletedAt?: number;
}

interface VersionSnapshot {
  id: string;
  title: string;
  content: string;
  folder: string;
  category: string;
  tags: string[];
  version: number;
  updatedAt: number;
}

interface SyncTable<T extends SyncRow> {
  get(key: string): Promise<T | undefined>;
  put(item: T): Promise<unknown>;
  delete(key: string): Promise<unknown>;
}

interface Adapter<T extends SyncRow> {
  entity: SyncEntity;
  table: SyncTable<T>;
  toRemote(row: T): RemoteFields;
  /** null when the remote document is malformed. Never guess: skip it. */
  fromRemote(userId: string, doc: RemoteDoc): T | null;
  snapshotLocal?(row: T): VersionSnapshot;
  snapshotRemote?(doc: RemoteDoc): VersionSnapshot | null;
}

/* ------------------------------------------------------------------ service */

export interface SyncResult {
  pushed: number;
  pulled: number;
  conflicts: number;
  errors: number;
  /** Not run: offline, or another tab holds the sync lock. */
  skipped: boolean;
  lastError: string | null;
}

export interface SyncOptions {
  isOnline?: () => boolean;
  now?: () => number;
  newId?: () => string;
}

const MAX_CONFLICT_ROUNDS = 3;

function isNetworkError(e: unknown): boolean {
  const code = (e as { code?: string } | null)?.code;
  const msg = e instanceof Error ? e.message : String(e);
  return code === 'unavailable' || /offline|network|failed to fetch/i.test(msg);
}

export function createSyncService(database: MemoMindDatabase, remote: RemoteStore, userId: string, opts: SyncOptions = {}) {
  const isOnline = opts.isOnline ?? (() => typeof navigator === 'undefined' || navigator.onLine);
  const now = opts.now ?? (() => Date.now());
  const newId = opts.newId ?? (() => crypto.randomUUID());

  const noteAdapter: Adapter<LocalNote> = {
    entity: 'note',
    table: database.notes as unknown as SyncTable<LocalNote>,
    toRemote: (n) => ({
      title: n.title,
      content: n.content,
      folder: n.folder ?? '',
      category: n.category,
      tags: n.tags,
      isFavorite: n.isFavorite,
      createdAt: n.createdAt,
      updatedAt: n.updatedAt,
      deletedAt: n.deletedAt ?? null,
    }),
    fromRemote: (uid, doc) => {
      const p = noteSchema.safeParse(doc.data);
      if (!p.success) return null;
      const { deletedAt, ...rest } = p.data;
      return { id: doc.id, userId: uid, ...rest, version: doc.version, baseVersion: doc.version, syncStatus: 'synced', ...(deletedAt !== null ? { deletedAt } : {}) };
    },
    snapshotLocal: (n) => ({ id: n.id, title: n.title, content: n.content, folder: n.folder ?? '', category: n.category, tags: n.tags, version: n.version, updatedAt: n.updatedAt }),
    snapshotRemote: (doc) => {
      const p = noteSchema.safeParse(doc.data);
      return p.success ? { id: doc.id, title: p.data.title, content: p.data.content, folder: p.data.folder, category: p.data.category, tags: p.data.tags, version: doc.version, updatedAt: p.data.updatedAt } : null;
    },
  };

  const taskAdapter: Adapter<LocalTask> = {
    entity: 'task',
     table: database.tasks as unknown as SyncTable<LocalTask>,
    toRemote: (t) => ({
      title: t.title,
      noteId: t.noteId,
      priority: t.priority,
      status: t.status,
      dueDate: t.dueDate,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      deletedAt: t.deletedAt ?? null,
    }),
    fromRemote: (uid, doc) => {
      const p = taskSchema.safeParse(doc.data);
      if (!p.success) return null;
      const { deletedAt, ...rest } = p.data;
      return { id: doc.id, userId: uid, ...rest, version: doc.version, baseVersion: doc.version, syncStatus: 'synced', ...(deletedAt !== null ? { deletedAt } : {}) };
    },
  };

  const courseAdapter: Adapter<Course> = {
    entity: 'course',
    table: database.courses as unknown as SyncTable<Course>,
    toRemote: (c) => ({
      title: c.title,
      description: c.description,
      subject: c.subject ?? '',
      color: c.color,
      progress: c.progress,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
      lastOpenedAt: c.lastOpenedAt,
      deletedAt: c.deletedAt ?? null,
    }),
    fromRemote: (uid, doc) => {
      const p = courseSchema.safeParse(doc.data);
      if (!p.success) return null;
      const { deletedAt, ...rest } = p.data;
      return { id: doc.id, userId: uid, ...rest, version: doc.version, baseVersion: doc.version, syncStatus: 'synced', ...(deletedAt !== null ? { deletedAt } : {}) };
    },
  };

  const documentAdapter: Adapter<CourseDocument> = {
    entity: 'document',
    table: database.documents as unknown as SyncTable<CourseDocument>,
    toRemote: (d) => ({
      courseId: d.courseId,
      title: d.title,
      fileName: d.fileName,
      format: d.format,
      fileSize: d.fileSize,
      pageCount: d.pageCount,
      charCount: d.charCount,
      textPreview: d.extractedText.slice(0, 15_000),
      chapters: d.chapters.slice(0, 100),
      status: d.status,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
      lastOpenedAt: d.lastOpenedAt,
      deletedAt: d.deletedAt ?? null,
    }),
    fromRemote: (uid, doc) => {
      const p = documentSchema.safeParse(doc.data);
      if (!p.success) return null;
      const { deletedAt, textPreview, ...rest } = p.data;
      return {
        id: doc.id,
        userId: uid,
        ...rest,
        extractedText: textPreview,
        version: doc.version,
        baseVersion: doc.version,
        syncStatus: 'synced',
        ...(deletedAt !== null ? { deletedAt } : {}),
      };
    },
  };

  async function archive(snap: VersionSnapshot, reason: NoteVersion['reason']): Promise<void> {
    await database.noteVersions.add({
      id: newId(),
      userId,
      noteId: snap.id,
      title: snap.title,
      content: snap.content,
      folder: snap.folder,
      category: snap.category,
      tags: snap.tags,
      version: snap.version,
      updatedAt: snap.updatedAt,
      savedAt: now(),
      reason,
    });
    const all = await database.noteVersions.where('noteId').equals(snap.id).sortBy('savedAt');
    const extra = all.length - MAX_VERSIONS_PER_NOTE;
    if (extra > 0) await database.noteVersions.bulkDelete(all.slice(0, extra).map((v) => v.id));
  }

  /* ---------------------------------------------------------------- push */

  async function pushOne<T extends SyncRow>(a: Adapter<T>, entry: SyncQueueEntry): Promise<{ conflicted: boolean }> {
    const row = await a.table.get(entry.entityId);
    if (!row || row.userId !== userId) {
      await removeEntry(database, entry); // already purged
      return { conflicted: false };
    }
    const pushedVersion = row.version;
    const data = a.toRemote(row);
    let expected = row.baseVersion ?? 0;
    let newVersion = Math.max(row.version, expected + 1);
    let conflicted = false;
    let adoptDoc: RemoteDoc | null = null;
    let adoptRow: T | null = null;

    for (let round = 0; ; round++) {
      const res = await remote.commit(a.entity, row.id, data, expected, newVersion);
      if (res.ok) break;
      if (round >= MAX_CONFLICT_ROUNDS) throw new Error('Too many consecutive sync conflicts');
      conflicted = true;

      if (resolveConflict(row.updatedAt, res.remote.data.updatedAt) === 'remote') {
        // The server copy is newer: adopt it, but keep our version in the history first.
        if (res.remote.data.deletedAt === null) {
          adoptRow = a.fromRemote(userId, res.remote);
          if (!adoptRow) throw new Error('Remote document is malformed; local copy kept.');
        }
        if (a.snapshotLocal) await archive(a.snapshotLocal(row), 'conflict-lost-local');
        adoptDoc = res.remote;
        break;
      }
      // Our copy is newer: keep the server copy in the history, then retry on top of it.
      const lost = a.snapshotRemote?.(res.remote);
      if (lost && res.remote.data.deletedAt === null) await archive(lost, 'conflict-lost-remote');
      expected = res.remote.version;
      newVersion = Math.max(row.version, expected + 1);
    }

    const newBase = adoptDoc ? adoptDoc.version : newVersion;
    await database.transaction(
      'rw',
      [database.notes, database.tasks, database.courses, database.documents, database.syncQueue],
      async () => {
      const cur = await a.table.get(row.id);
      if (!cur) {
        await removeEntry(database, entry);
        return;
      }
      if (cur.version !== pushedVersion) {
        // Edited again while the push was in flight: keep it pending, rebased on the new server version.
        await a.table.put({ ...cur, baseVersion: newBase } as T);
        return;
      }
      if (adoptDoc) {
        if (adoptRow) await a.table.put(adoptRow);
        else await a.table.delete(row.id); // the server copy is a tombstone and it won
      } else if (data.deletedAt !== null) {
        await a.table.delete(row.id); // tombstone delivered: purge locally
      } else {
        await a.table.put({ ...cur, version: newVersion, baseVersion: newVersion, syncStatus: 'synced' } as T);
      }
      await removeEntry(database, entry);
    });
    return { conflicted };
  }

  /* ---------------------------------------------------------------- pull */

  async function applyRemote<T extends SyncRow>(a: Adapter<T>, doc: RemoteDoc): Promise<number> {
    return database.transaction('rw', [database.notes, database.tasks, database.courses, database.documents], async () => {
      const local = await a.table.get(doc.id);
      if (!local) {
        if (doc.data.deletedAt !== null) return 0;
        const row = a.fromRemote(userId, doc);
        if (!row) return 0;
        await a.table.put(row);
        return 1;
      }
      if (local.userId !== userId) return 0;
      if ((local.baseVersion ?? 0) === doc.version) return 0; // already have this version (e.g. our own push)
      if (local.syncStatus !== 'synced') return 0; // local edits pending: the push stage resolves it
      if (doc.data.deletedAt !== null) {
        await a.table.delete(doc.id);
        return 1;
      }
      const row = a.fromRemote(userId, doc);
      if (!row) return 0;
      if (a.entity === 'document') {
        const localDoc = local as unknown as CourseDocument;
        const remoteDoc = row as unknown as CourseDocument;
        if (localDoc.extractedText.length > remoteDoc.extractedText.length && localDoc.charCount === remoteDoc.charCount) {
          remoteDoc.extractedText = localDoc.extractedText;
          remoteDoc.pages = localDoc.pages;
          remoteDoc.hasBinaryFile = localDoc.hasBinaryFile;
        }
      }
      await a.table.put(row);
      return 1;
    });
  }

  async function pullEntity<T extends SyncRow>(a: Adapter<T>): Promise<number> {
    const key = `cursor:${userId}:${a.entity}`;
    let cursor = (await database.syncMeta.get(key))?.value ?? null;
    let applied = 0;
    for (let page = 0; page < 50; page++) {
      const { docs, cursorMs } = await remote.pullSince(a.entity, cursor);
      for (const doc of docs) applied += await applyRemote(a, doc);
      const advanced = cursorMs !== null && cursorMs !== cursor;
      if (cursorMs !== null) await database.syncMeta.put({ key, value: cursorMs });
      cursor = cursorMs;
      if (!advanced || docs.length < PULL_PAGE_SIZE) break;
    }
    return applied;
  }

  /** AI history is append-only metadata (never note content): push whatever is still pending. */
  async function pushHistory(): Promise<void> {
    const pending = await database.aiHistory
      .where('syncStatus')
      .equals('pending')
      .filter((r) => r.userId === userId)
      .toArray();
    for (let i = 0; i < pending.length; i += 200) {
      const chunk = pending.slice(i, i + 200);
      await remote.pushHistory(
        chunk.map((r) => ({ id: r.id, taskType: r.taskType, source: r.source, createdAt: r.createdAt, durationMs: r.durationMs, inputChars: r.inputChars, noteId: r.noteId })),
      );
      await database.aiHistory.where('id').anyOf(chunk.map((r) => r.id)).modify({ syncStatus: 'synced' });
    }
  }

  /* ---------------------------------------------------------------- orchestration */

  async function runOnce(): Promise<SyncResult> {
    const result: SyncResult = { pushed: 0, pulled: 0, conflicts: 0, errors: 0, skipped: false, lastError: null };

    for (const entry of await listPending(database, userId)) {
      try {
        const adapter =
          entry.entity === 'note'
            ? noteAdapter
            : entry.entity === 'task'
              ? taskAdapter
              : entry.entity === 'course'
                ? courseAdapter
                : documentAdapter;
        const { conflicted } = await pushOne(adapter as Adapter<SyncRow>, entry);
        result.pushed++;
        if (conflicted) result.conflicts++;
      } catch (e) {
        if (isNetworkError(e)) {
          result.lastError = 'Connection lost. Changes are kept and will sync later.';
          break;
        }
        result.errors++;
        result.lastError = e instanceof Error ? e.message : String(e);
        await markFailed(database, entry, e);
        if (entry.entity === 'note') {
          await database.notes.where('id').equals(entry.entityId).modify({ syncStatus: 'error' });
        } else if (entry.entity === 'task') {
          await database.tasks.where('id').equals(entry.entityId).modify({ syncStatus: 'error' });
        } else if (entry.entity === 'course') {
          await database.courses.where('id').equals(entry.entityId).modify({ syncStatus: 'error' });
        } else {
          await database.documents.where('id').equals(entry.entityId).modify({ syncStatus: 'error' });
        }
      }
    }

    try {
      result.pulled += await pullEntity(noteAdapter);
      result.pulled += await pullEntity(taskAdapter);
      result.pulled += await pullEntity(courseAdapter);
      result.pulled += await pullEntity(documentAdapter);
    } catch (e) {
      if (!isNetworkError(e)) {
        result.errors++;
        result.lastError = e instanceof Error ? e.message : String(e);
      }
    }
    try {
      await pushHistory();
    } catch {
      /* history is best effort; it stays pending */
    }
    return result;
  }

  /** Cross-tab guard. Falls back to "just run" where Web Locks are unavailable. */
  async function withLock(): Promise<SyncResult> {
    const locks = (globalThis as { navigator?: { locks?: { request: (...a: unknown[]) => Promise<unknown> } } }).navigator?.locks;
    if (!locks) return runOnce();
    const out = await locks.request(`memomind-sync-${userId}`, { ifAvailable: true }, async (lock: unknown) => (lock ? runOnce() : null));
    return (out as SyncResult | null) ?? { pushed: 0, pulled: 0, conflicts: 0, errors: 0, skipped: true, lastError: null };
  }

  let inflight: Promise<SyncResult> | null = null;

  /** Single-flight: concurrent callers share one run, so a change is never pushed twice. */
  function syncNow(): Promise<SyncResult> {
    if (!isOnline()) {
      return Promise.resolve({ pushed: 0, pulled: 0, conflicts: 0, errors: 0, skipped: true, lastError: null });
    }
    inflight ??= (async () => {
      setStatus({ syncing: true });
      try {
        const r = await withLock();
        setStatus({ syncing: false, lastSyncAt: r.skipped ? status.lastSyncAt : now(), lastError: r.lastError });
        return r;
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        setStatus({ syncing: false, lastError: message });
        return { pushed: 0, pulled: 0, conflicts: 0, errors: 1, skipped: false, lastError: message };
      } finally {
        inflight = null;
      }
    })();
    return inflight;
  }

  return { syncNow };
}
