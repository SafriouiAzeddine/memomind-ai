import { enqueue } from '../sync/syncQueue';
import { getDb, type MemoMindDB } from './db';
import type { Note } from '../../types/models';

export interface NoteInput {
  title?: string;
  content?: string;
  category?: string | null;
  tags?: string[];
}
export type NotePatch = Partial<Pick<Note, 'title' | 'content' | 'category' | 'tags' | 'favorite' | 'archived'>>;

const normTags = (tags: string[] = []) => [...new Set(tags.map((t) => t.trim()).filter(Boolean))];

/** Every write goes to IndexedDB first and enqueues a sync entry in the same transaction. */
export async function createNote(input: NoteInput = {}, db: MemoMindDB = getDb()): Promise<Note> {
  const now = Date.now();
  const note: Note = {
    id: crypto.randomUUID(),
    title: input.title ?? '',
    content: input.content ?? '',
    category: input.category ?? null,
    tags: normTags(input.tags),
    favorite: false,
    archived: false,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    localVersion: 1,
    baseRev: 0,
    syncState: 'pending',
  };
  await db.transaction('rw', db.notes, db.syncQueue, async () => {
    await db.notes.add(note);
    await enqueue(db, 'note', note.id, now);
  });
  return note;
}

export async function updateNote(id: string, patch: NotePatch, db: MemoMindDB = getDb()): Promise<Note> {
  return db.transaction('rw', db.notes, db.syncQueue, async () => {
    const cur = await db.notes.get(id);
    if (!cur || cur.deletedAt !== null) throw new Error(`Note ${id} not found`);
    const now = Date.now();
    const next: Note = {
      ...cur,
      ...patch,
      tags: patch.tags ? normTags(patch.tags) : cur.tags,
      updatedAt: now,
      localVersion: cur.localVersion + 1,
      syncState: 'pending',
    };
    await db.notes.put(next);
    await enqueue(db, 'note', id, now);
    return next;
  });
}

/** Soft delete (tombstone) so the deletion can sync. The row is purged after a successful push. */
export async function deleteNote(id: string, db: MemoMindDB = getDb()): Promise<void> {
  await db.transaction('rw', db.notes, db.tasks, db.syncQueue, async () => {
    const cur = await db.notes.get(id);
    if (!cur || cur.deletedAt !== null) return;
    const now = Date.now();
    await db.notes.put({ ...cur, deletedAt: now, updatedAt: now, localVersion: cur.localVersion + 1, syncState: 'pending' });
    await enqueue(db, 'note', id, now);
  });
}

export async function getNote(id: string, db: MemoMindDB = getDb()): Promise<Note | undefined> {
  const n = await db.notes.get(id);
  return n && n.deletedAt === null ? n : undefined;
}

export interface NoteFilter {
  favorite?: boolean;
  archived?: boolean; // default false: archived notes are hidden unless asked
  category?: string;
  tag?: string;
}

export async function listNotes(filter: NoteFilter = {}, db: MemoMindDB = getDb()): Promise<Note[]> {
  const rows = await db.notes.orderBy('updatedAt').reverse().toArray();
  return rows.filter(
    (n) =>
      n.deletedAt === null &&
      n.archived === (filter.archived ?? false) &&
      (filter.favorite === undefined || n.favorite === filter.favorite) &&
      (filter.category === undefined || n.category === filter.category) &&
      (filter.tag === undefined || n.tags.includes(filter.tag)),
  );
}

/** Classic local search over title, content and tags. Works fully offline. */
export async function searchNotes(query: string, db: MemoMindDB = getDb()): Promise<Note[]> {
  const q = query.trim().toLowerCase();
  if (!q) return listNotes({}, db);
  const rows = await db.notes.orderBy('updatedAt').reverse().toArray();
  return rows.filter(
    (n) =>
      n.deletedAt === null &&
      !n.archived &&
      (n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q) || n.tags.some((t) => t.toLowerCase().includes(q))),
  );
}
