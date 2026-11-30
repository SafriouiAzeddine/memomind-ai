import { enqueue } from '../sync/syncQueue';
import { db, type LocalNote, type MemoMindDatabase } from './db';

export type NoteUpdates = Partial<Pick<LocalNote, 'title' | 'content' | 'folder' | 'category' | 'tags' | 'isFavorite'>>;

/**
 * Every write goes to IndexedDB first. The queue entry is written in the SAME transaction,
 * so a crash can never leave a saved change that will not be synced.
 */
export async function createNote(note: LocalNote, database: MemoMindDatabase = db): Promise<void> {
  await database.transaction('rw', database.notes, database.syncQueue, async () => {
    await database.notes.add(note);
    await enqueue(database, note.userId, 'note', note.id, note.updatedAt);
  });
}

export async function getNote(id: string, database: MemoMindDatabase = db): Promise<LocalNote | undefined> {
  const note = await database.notes.get(id);
  return note && !note.deletedAt ? note : undefined;
}

export async function getAllNotes(userId: string, database: MemoMindDatabase = db): Promise<LocalNote[]> {
  const rows = await database.notes
    .where('userId')
    .equals(userId)
    .filter((note) => !note.deletedAt)
    .toArray();
  return rows.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function updateNote(id: string, updates: NoteUpdates, database: MemoMindDatabase = db): Promise<LocalNote> {
  return database.transaction('rw', database.notes, database.syncQueue, async () => {
    const current = await database.notes.get(id);
    if (!current || current.deletedAt) throw new Error('This note no longer exists.');
    const now = Date.now();
    const next: LocalNote = { ...current, ...updates, updatedAt: now, version: current.version + 1, syncStatus: 'pending' };
    await database.notes.put(next);
    await enqueue(database, current.userId, 'note', id, now);
    return next;
  });
}

/** Logical delete: keeps a tombstone so the deletion can be replicated to Firestore. */
export async function deleteNote(id: string, database: MemoMindDatabase = db): Promise<void> {
  await database.transaction('rw', database.notes, database.syncQueue, async () => {
    const current = await database.notes.get(id);
    if (!current || current.deletedAt) return;
    const now = Date.now();
    await database.notes.put({ ...current, deletedAt: now, updatedAt: now, version: current.version + 1, syncStatus: 'pending' });
    await enqueue(database, current.userId, 'note', id, now);
  });
}
