import type { RecordedSource, AITaskType } from './ai';

export type SyncState = 'synced' | 'pending';
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskStatus = 'todo' | 'in_progress' | 'done';

/** Local-only bookkeeping, never sent to Firestore. */
export interface LocalSyncFields {
  /** Incremented on every local edit. Lets sync detect edits made while a push was in flight. */
  localVersion: number;
  /** Server `rev` this record was last based on (0 = never synced). Used for optimistic concurrency. */
  baseRev: number;
  syncState: SyncState;
}

export interface NoteData {
  id: string;
  title: string;
  content: string;
  category: string | null;
  tags: string[];
  favorite: boolean;
  archived: boolean;
  createdAt: number; // epoch ms
  updatedAt: number; // epoch ms (client clock)
  /** Tombstone. A deleted note stays until the deletion is synced. */
  deletedAt: number | null;
}
export type Note = NoteData & LocalSyncFields;

export interface TaskData {
  id: string;
  title: string;
  noteId: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string | null; // YYYY-MM-DD
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}
export type Task = TaskData & LocalSyncFields;

export type SyncEntity = 'note' | 'task';

export interface QueueEntry {
  seq?: number;
  /** `${entity}:${entityId}`. Unique, so repeated edits coalesce into one pending push. */
  key: string;
  entity: SyncEntity;
  entityId: string;
  enqueuedAt: number;
  attempts: number;
  lastError: string | null;
}

/** One row per AI request that actually completed. Analytics are computed from these only. */
export interface AIHistoryRecord {
  id: string;
  taskType: AITaskType;
  source: RecordedSource;
  createdAt: number;
  durationMs: number;
  /** Length only. Note content is never stored in the history. */
  inputChars: number;
  noteId: string | null;
}
