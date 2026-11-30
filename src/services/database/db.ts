import Dexie, { type EntityTable } from 'dexie';
import { DEFAULT_AI_SETTINGS, type AISettings } from '../../types/ai';
import type {
  ChatConversation,
  ChatMessage,
  Course,
  CourseDocument,
  CourseSummary,
  DocumentChunk,
  Flashcard,
  FlashcardReview,
  Quiz,
  QuizAttempt,
  StudyPlan,
  StudySession,
} from '../../types/learning';
import type { AIHistoryRecord } from '../../types/models';

export type SyncStatus = 'pending' | 'synced' | 'error';
export type SyncEntity = 'note' | 'task';

export interface LocalNote {
  id: string;
  userId: string;

  title: string;
  content: string;

  folder?: string;
  category: string;
  tags: string[];

  isFavorite: boolean;

  createdAt: number;
  updatedAt: number;

  /** Incremented on every local edit. */
  version: number;
  /** Server version this record was last in sync with (0 = never synced). Used to detect conflicts. */
  baseVersion?: number;

  syncStatus: SyncStatus;

  /** Logical deletion (tombstone). Kept until the deletion has reached Firestore. */
  deletedAt?: number;
}

export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskStatus = 'todo' | 'in_progress' | 'done';

export interface LocalTask {
  id: string;
  userId: string;
  title: string;
  noteId: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string | null; // YYYY-MM-DD
  createdAt: number;
  updatedAt: number;
  version: number;
  baseVersion?: number;
  syncStatus: SyncStatus;
  deletedAt?: number;
}

/** Persistent sync queue: survives closing the browser. One entry per record (edits coalesce). */
export interface SyncQueueEntry {
  seq?: number;
  /** `${userId}:${entity}:${entityId}` (unique) */
  key: string;
  userId: string;
  entity: SyncEntity;
  entityId: string;
  enqueuedAt: number;
  attempts: number;
  lastError: string | null;
}

export interface LocalAIHistory extends AIHistoryRecord {
  userId: string;
  syncStatus: 'pending' | 'synced';
}

/** Older copies of a note that lost a sync conflict. Nothing is silently discarded. */
export interface NoteVersion {
  id: string;
  userId: string;
  noteId: string;
  title: string;
  content: string;
  folder?: string;
  category: string;
  tags: string[];
  version: number;
  updatedAt: number;
  savedAt: number;
  reason: 'conflict-lost-local' | 'conflict-lost-remote';
}

export class MemoMindDatabase extends Dexie {
  notes!: EntityTable<LocalNote, 'id'>;
  tasks!: EntityTable<LocalTask, 'id'>;
  syncQueue!: EntityTable<SyncQueueEntry, 'seq'>;
  aiHistory!: EntityTable<LocalAIHistory, 'id'>;
  noteVersions!: EntityTable<NoteVersion, 'id'>;
  syncMeta!: EntityTable<{ key: string; value: number | null }, 'key'>;
  settings!: EntityTable<{ key: string; value: unknown }, 'key'>;

  // Learning platform tables (v2)
  courses!: EntityTable<Course, 'id'>;
  documents!: EntityTable<CourseDocument, 'id'>;
  documentChunks!: EntityTable<DocumentChunk, 'id'>;
  summaries!: EntityTable<CourseSummary, 'id'>;
  quizzes!: EntityTable<Quiz, 'id'>;
  quizAttempts!: EntityTable<QuizAttempt, 'id'>;
  flashcards!: EntityTable<Flashcard, 'id'>;
  flashcardReviews!: EntityTable<FlashcardReview, 'id'>;
  studyPlans!: EntityTable<StudyPlan, 'id'>;
  studySessions!: EntityTable<StudySession, 'id'>;
  chatConversations!: EntityTable<ChatConversation, 'id'>;
  chatMessages!: EntityTable<ChatMessage, 'id'>;
  documentBlobs!: EntityTable<{ documentId: string; userId: string; blob: Blob }, 'documentId'>;

  constructor(name = 'MemoMindDB') {
    super(name);
    this.version(1).stores({
      notes: 'id, userId, updatedAt, syncStatus',
      tasks: 'id, userId, noteId, status, updatedAt, syncStatus',
      syncQueue: '++seq, &key, userId, enqueuedAt',
      aiHistory: 'id, userId, createdAt, source, syncStatus',
      noteVersions: 'id, userId, noteId, savedAt',
      syncMeta: 'key',
      settings: 'key',
    });

    this.version(2).stores({
      notes: 'id, userId, updatedAt, syncStatus',
      tasks: 'id, userId, noteId, status, updatedAt, syncStatus',
      syncQueue: '++seq, &key, userId, enqueuedAt',
      aiHistory: 'id, userId, createdAt, source, syncStatus',
      noteVersions: 'id, userId, noteId, savedAt',
      syncMeta: 'key',
      settings: 'key',
      courses: 'id, userId, updatedAt, lastOpenedAt, syncStatus',
      documents: 'id, userId, courseId, updatedAt, lastOpenedAt, syncStatus',
      documentChunks: 'id, userId, courseId, documentId, pageNumber',
      summaries: 'id, userId, courseId, documentId, updatedAt, syncStatus',
      quizzes: 'id, userId, courseId, updatedAt, syncStatus',
      quizAttempts: 'id, userId, quizId, courseId, completedAt, syncStatus',
      flashcards: 'id, userId, courseId, documentId, nextReviewAt, status, syncStatus',
      flashcardReviews: 'id, userId, flashcardId, reviewedAt',
      studyPlans: 'id, userId, courseId, updatedAt, syncStatus',
      studySessions: 'id, userId, planId, courseId, scheduledDate, status, syncStatus',
      chatConversations: 'id, userId, courseId, updatedAt',
      chatMessages: 'id, userId, conversationId, createdAt',
    });

    this.version(3).stores({
      documentBlobs: 'documentId, userId',
    });
  }
}

/** The app's local database. Every record carries a userId and every query filters on it. */
export const db = new MemoMindDatabase();

export async function getAISettings(userId: string, database: MemoMindDatabase = db): Promise<AISettings> {
  const row = await database.settings.get(`ai:${userId}`);
  return { ...DEFAULT_AI_SETTINGS, ...((row?.value as Partial<AISettings>) ?? {}) };
}

export async function setAISettings(userId: string, patch: Partial<AISettings>, database: MemoMindDatabase = db): Promise<AISettings> {
  const next = { ...(await getAISettings(userId, database)), ...patch };
  await database.settings.put({ key: `ai:${userId}`, value: next });
  return next;
}
