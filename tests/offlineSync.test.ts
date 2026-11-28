import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { MemoMindDB } from '../src/services/database/db';
import { createNote, deleteNote, listNotes, searchNotes, updateNote } from '../src/services/database/notesRepo';
import { createTask, updateTask } from '../src/services/database/tasksRepo';
import { createSyncService, type CommitResult, type RemoteDoc, type RemoteStore } from '../src/services/sync/syncService';
import type { NoteData, SyncEntity, TaskData } from '../src/types/models';

/** In-memory stand-in for Firestore with the same compare-and-set contract. */
class FakeRemote implements RemoteStore {
  docs = new Map<string, RemoteDoc<any>>();
  commits = 0;
  clock = 1000;
  async commit<T extends NoteData | TaskData>(e: SyncEntity, id: string, data: T, expectedRev: number): Promise<CommitResult<T>> {
    const key = `${e}:${id}`;
    const cur = this.docs.get(key);
    if ((cur?.rev ?? 0) !== expectedRev) return { ok: false, remote: cur as RemoteDoc<T> };
    this.commits++;
    const rev = (cur?.rev ?? 0) + 1;
    this.docs.set(key, { id, rev, serverUpdatedAtMs: ++this.clock, data });
    return { ok: true, rev };
  }
  async pullSince<T extends NoteData | TaskData>(e: SyncEntity, cursor: number | null) {
    const docs = [...this.docs.entries()].filter(([k, d]) => k.startsWith(e + ':') && (cursor === null || d.serverUpdatedAtMs >= cursor)).map(([, d]) => d as RemoteDoc<T>);
    return { docs, cursorMs: docs.length ? Math.max(...docs.map((d) => d.serverUpdatedAtMs)) : cursor };
  }
}

let n = 0;
let db: MemoMindDB;
beforeEach(() => {
  db = new MemoMindDB(`test-${++n}`);
});

describe('IndexedDB persistence (offline CRUD)', () => {
  it('creates, edits, searches, soft-deletes', async () => {
    const a = await createNote({ title: 'ML notes', content: 'gradient descent', tags: ['AI'] }, db);
    await updateNote(a.id, { content: 'gradient descent and SGD', favorite: true }, db);
    expect((await searchNotes('sgd', db)).map((x) => x.id)).toEqual([a.id]);
    expect((await searchNotes('ai', db)).length).toBe(1); // tag match
    expect((await listNotes({ favorite: true }, db)).length).toBe(1);
    await deleteNote(a.id, db);
    expect(await listNotes({}, db)).toHaveLength(0);
    expect(await db.notes.get(a.id)).toMatchObject({ syncState: 'pending' }); // tombstone kept until synced
  });
  it('coalesces repeated edits into one queue entry', async () => {
    const a = await createNote({ title: 'x' }, db);
    for (let i = 0; i < 5; i++) await updateNote(a.id, { content: String(i) }, db);
    expect(await db.syncQueue.count()).toBe(1);
  });
});

describe('sync (Test 8: offline changes then reconnect)', () => {
  it('pushes everything pending, once, and goes idle', async () => {
    const remote = new FakeRemote();
    let online = false;
    const sync = createSyncService(db, remote, { isOnline: () => online });
    const a = await createNote({ title: 'offline note', content: 'hello' }, db);
    const t = await createTask({ title: 'do it', noteId: a.id }, db);
    await updateTask(t.id, { status: 'done' }, db);
    expect((await sync.syncNow()).skipped).toBe(true); // offline: nothing lost, nothing sent
    expect(await db.syncQueue.count()).toBe(2);

    online = true;
    const [r1, r2] = await Promise.all([sync.syncNow(), sync.syncNow()]); // single-flight
    expect(r1).toBe(r2);
    expect(r1).toMatchObject({ pushed: 2, errors: 0 });
    expect(remote.commits).toBe(2);
    expect(await db.syncQueue.count()).toBe(0);
    expect(await db.notes.get(a.id)).toMatchObject({ syncState: 'synced', baseRev: 1 });
    expect(await sync.syncNow()).toMatchObject({ pushed: 0 });
  });

  it('delivers a deletion then purges the tombstone', async () => {
    const remote = new FakeRemote();
    const sync = createSyncService(db, remote, { isOnline: () => true });
    const a = await createNote({ title: 'bye' }, db);
    await sync.syncNow();
    await deleteNote(a.id, db);
    await sync.syncNow();
    expect(await db.notes.get(a.id)).toBeUndefined();
    expect(remote.docs.get(`note:${a.id}`)!.data.deletedAt).not.toBeNull();
  });

  it('conflict: concurrent edits keep both texts (merged + conflict copy)', async () => {
    const remote = new FakeRemote();
    const sync = createSyncService(db, remote, { isOnline: () => true });
    const a = await createNote({ title: 'shared', content: 'v0' }, db);
    await sync.syncNow();
    // Another device edits the server copy.
    const doc = remote.docs.get(`note:${a.id}`)!;
    remote.docs.set(`note:${a.id}`, { ...doc, rev: doc.rev + 1, data: { ...doc.data, content: 'from other device', updatedAt: Date.now() + 5000 } });
    await updateNote(a.id, { content: 'from this device' }, db);
    const r = await sync.syncNow();
    expect(r.conflicts).toBe(1);
    const all = await db.notes.toArray();
    expect(all.map((x) => x.content).sort()).toEqual(['from other device', 'from this device']);
  });

  it('pulls remote notes created on another device', async () => {
    const remote = new FakeRemote();
    remote.docs.set('note:r1', { id: 'r1', rev: 1, serverUpdatedAtMs: 5, data: { id: 'r1', title: 'remote', content: '', category: null, tags: [], favorite: false, archived: false, createdAt: 1, updatedAt: 1, deletedAt: null } });
    const r = await createSyncService(db, remote, { isOnline: () => true }).syncNow();
    expect(r.pulled).toBe(1);
    expect((await db.notes.get('r1'))!.title).toBe('remote');
  });
});
