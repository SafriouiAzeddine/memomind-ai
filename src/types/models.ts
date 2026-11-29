import type { AITaskType, RecordedSource } from './ai';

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
