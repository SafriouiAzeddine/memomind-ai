import Dexie, { type Table } from 'dexie';
import { DEFAULT_AI_SETTINGS, type AISettings } from '../../types/ai';
import type { AIHistoryRecord, Note, QueueEntry, Task } from '../../types/models';

export class MemoMindDB extends Dexie {
  notes!: Table<Note, string>;
  tasks!: Table<Task, string>;
  syncQueue!: Table<QueueEntry, number>;
  aiHistory!: Table<AIHistoryRecord, string>;
  syncMeta!: Table<{ key: string; value: number | null }, string>;
  settings!: Table<{ key: string; value: unknown }, string>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      notes: 'id, updatedAt, category, favorite, archived, deletedAt, syncState, *tags',
      tasks: 'id, noteId, status, priority, dueDate, updatedAt, deletedAt, syncState',
      syncQueue: '++seq, &key, entity, enqueuedAt',
      aiHistory: 'id, createdAt, source, taskType',
      syncMeta: 'key',
      settings: 'key',
    });
  }
}

/**
 * One IndexedDB database per signed-in user, so two accounts on one browser never see each other's notes.
 * Call openDatabaseForUser(uid) once auth state is known (Firebase Auth persists sessions offline).
 */
let active: MemoMindDB | null = null;

export function openDatabaseForUser(uid: string): MemoMindDB {
  const name = `memomind-${uid}`;
  if (active && active.name === name) return active;
  active?.close();
  active = new MemoMindDB(name);
  return active;
}

export function getDb(): MemoMindDB {
  if (!active) throw new Error('Database not opened. Call openDatabaseForUser(uid) after sign-in.');
  return active;
}

export function closeDatabase(): void {
  active?.close();
  active = null;
}

export async function getAISettings(db: MemoMindDB = getDb()): Promise<AISettings> {
  const row = await db.settings.get('ai');
  return { ...DEFAULT_AI_SETTINGS, ...((row?.value as Partial<AISettings>) ?? {}) };
}

export async function setAISettings(patch: Partial<AISettings>, db: MemoMindDB = getDb()): Promise<AISettings> {
  const next = { ...(await getAISettings(db)), ...patch };
  // privacyFirst overrides cloudFallback at routing time; the stored fallback choice is kept
  // so turning Privacy First off restores the user's previous setting.
  await db.settings.put({ key: 'ai', value: next });
  return next;
}
