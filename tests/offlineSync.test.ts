import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { MemoMindDatabase, type LocalNote } from '../src/services/database/db';
import { createNote, deleteNote, getAllNotes, updateNote } from '../src/services/database/noteRepository';
import { createTask, updateTask } from '../src/services/database/taskRepository';
import { createSyncService, type CommitResult, type HistoryPayload, type RemoteDoc, type RemoteFields, type RemoteStore } from '../src/services/sync/syncService';
import type { SyncEntity } from '../src/services/database/db';

/** In-memory stand-in for Firestore with the same compare-and-set contract. */
class FakeRemote implements RemoteStore {
  docs = new Map<string, RemoteDoc>();
  history: HistoryPayload[] = [];
  commits = 0;
  clock = 1000;
  async commit(entity: SyncEntity, id: string, data: RemoteFields, expectedVersion: number, newVersion: number): Promise<CommitResult> {
    const key = `${entity}:${id}`;
    const cur = this.docs.get(key);
    if ((cur?.version ?? 0) !== expectedVersion) return { ok: false, remote: cur ?? { id, version: 0, serverUpdatedAtMs: 0, data: { updatedAt: 0, deletedAt: null } } };
    this.commits++;
    this.docs.set(key, { id, version: newVersion, serverUpdatedAtMs: ++this.clock, data });
    return { ok: true };
  }
  async pullSince(entity: SyncEntity, cursor: number | null) {
    const docs = [...this.docs.entries()].filter(([k, d]) => k.startsWith(`${entity}:`) && (cursor === null || d.serverUpdatedAtMs >= cursor)).map(([, d]) => d);
    return { docs, cursorMs: docs.length ? Math.max(...docs.map((d) => d.serverUpdatedAtMs)) : cursor };
  }
  async pushHistory(records: HistoryPayload[]) {
    this.history.push(...records);
  }
}

const UID = 'user-1';
let n = 0;
let db: MemoMindDatabase;

const note = (o: Partial<LocalNote> = {}): LocalNote => ({
  id: crypto.randomUUID(), userId: UID, title: 'T', content: 'c', category: '', tags: [], isFavorite: false,
  createdAt: Date.now(), updatedAt: Date.now(), version: 1, baseVersion: 0, syncStatus: 'pending', ...o,
});

beforeEach(() => {
  db = new MemoMindDatabase(`test-${++n}`);
});

describe('local persistence (works offline)', () => {
  it('creates, edits and logically deletes; queue entries coalesce', async () => {
    const a = note({ title: 'ML notes' });
    await createNote(a, db);
    for (let i = 0; i < 5; i++) await updateNote(a.id, { content: String(i) }, db);
    expect(await db.syncQueue.count()).toBe(1);
    const cur = (await db.notes.get(a.id))!;
    expect(cur).toMatchObject({ version: 6, syncStatus: 'pending', content: '4' });
    await deleteNote(a.id, db);
    expect(await getAllNotes(UID, db)).toHaveLength(0);
    expect((await db.notes.get(a.id))!.deletedAt).toBeTypeOf('number'); // tombstone kept until synced
  });

  it('isolates users', async () => {
    await createNote(note({ userId: 'someone-else' }), db);
    await createNote(note(), db);
    expect(await getAllNotes(UID, db)).toHaveLength(1);
  });
});

describe('sync', () => {
  it('Test 8: offline changes are kept, then pushed once on reconnect', async () => {
    const remote = new FakeRemote();
    let online = false;
    const sync = createSyncService(db, remote, UID, { isOnline: () => online });
    const a = note();
    await createNote(a, db);
    await createTask({ id: 't1', userId: UID, title: 'do it', noteId: a.id, priority: 'high', status: 'todo', dueDate: null, createdAt: 1, updatedAt: 1, version: 1, baseVersion: 0, syncStatus: 'pending' }, db);
    await updateTask('t1', { status: 'done' }, db);
    expect((await sync.syncNow()).skipped).toBe(true);
    expect(await db.syncQueue.count()).toBe(2);

    online = true;
    const [r1, r2] = await Promise.all([sync.syncNow(), sync.syncNow()]); // single-flight
    expect(r1).toBe(r2);
    expect(r1).toMatchObject({ pushed: 2, errors: 0 });
    expect(remote.commits).toBe(2);
    expect(await db.syncQueue.count()).toBe(0);
    expect(await db.notes.get(a.id)).toMatchObject({ syncStatus: 'synced', baseVersion: 1 });
    expect(await sync.syncNow()).toMatchObject({ pushed: 0 });
  });

  it('delivers a deletion, then purges the tombstone', async () => {
    const remote = new FakeRemote();
    const sync = createSyncService(db, remote, UID, { isOnline: () => true });
    const a = note();
    await createNote(a, db);
    await sync.syncNow();
    await deleteNote(a.id, db);
    await sync.syncNow();
    expect(await db.notes.get(a.id)).toBeUndefined();
    expect(remote.docs.get(`note:${a.id}`)!.data.deletedAt).not.toBeNull();
  });

  it('conflict, remote is newer: adopts the remote copy and keeps the local text in the history', async () => {
    const remote = new FakeRemote();
    const sync = createSyncService(db, remote, UID, { isOnline: () => true });
    const a = note({ content: 'v0' });
    await createNote(a, db);
    await sync.syncNow();
    const doc = remote.docs.get(`note:${a.id}`)!;
    remote.docs.set(`note:${a.id}`, { ...doc, version: doc.version + 1, data: { ...doc.data, content: 'from other device', updatedAt: Date.now() + 60_000 } });
    await updateNote(a.id, { content: 'from this device' }, db);
    const r = await sync.syncNow();
    expect(r.conflicts).toBe(1);
    expect((await db.notes.get(a.id))!.content).toBe('from other device');
    const versions = await db.noteVersions.toArray();
    expect(versions.map((v) => [v.content, v.reason])).toEqual([['from this device', 'conflict-lost-local']]);
  });

  it('conflict, local is newer: overwrites the server and keeps the server text in the history', async () => {
    const remote = new FakeRemote();
    const sync = createSyncService(db, remote, UID, { isOnline: () => true });
    const a = note({ content: 'v0' });
    await createNote(a, db);
    await sync.syncNow();
    const doc = remote.docs.get(`note:${a.id}`)!;
    remote.docs.set(`note:${a.id}`, { ...doc, version: doc.version + 1, data: { ...doc.data, content: 'old remote edit', updatedAt: 1 } });
    await updateNote(a.id, { content: 'newer local edit' }, db);
    await sync.syncNow();
    expect(remote.docs.get(`note:${a.id}`)!.data.content).toBe('newer local edit');
    expect((await db.notes.get(a.id))!.syncStatus).toBe('synced');
    expect((await db.noteVersions.toArray()).map((v) => [v.content, v.reason])).toEqual([['old remote edit', 'conflict-lost-remote']]);
  });

  it('pulls notes created on another device', async () => {
    const remote = new FakeRemote();
    remote.docs.set('note:r1', { id: 'r1', version: 1, serverUpdatedAtMs: 5, data: { title: 'remote', content: '', category: '', tags: [], isFavorite: false, createdAt: 1, updatedAt: 1, deletedAt: null } });
    const r = await createSyncService(db, remote, UID, { isOnline: () => true }).syncNow();
    expect(r.pulled).toBe(1);
    expect(await db.notes.get('r1')).toMatchObject({ userId: UID, title: 'remote', syncStatus: 'synced', baseVersion: 1 });
  });

  it('pushes AI history metadata once', async () => {
    const remote = new FakeRemote();
    await db.aiHistory.add({ id: 'h1', userId: UID, taskType: 'summary', source: 'IN_CLOUD', createdAt: 1, durationMs: 10, inputChars: 5, noteId: null, syncStatus: 'pending' });
    const sync = createSyncService(db, remote, UID, { isOnline: () => true });
    await sync.syncNow();
    await sync.syncNow();
    expect(remote.history).toHaveLength(1);
    expect((await db.aiHistory.get('h1'))!.syncStatus).toBe('synced');
  });
});
