/** Types used by UI code. Re-exports the shared AI types so components import from one place. */
import type { LocalModelStatus, RecordedSource } from '../../types/ai';

export * from '../../types/ai';

export interface SummaryResult {
  summary: string;
  /** What Firebase AI Logic reported for THIS request (result.response.inferenceSource). */
  source: RecordedSource;
  durationMs: number;
}

export interface InitializeLocalAIResult {
  ok: boolean;
  status: LocalModelStatus;
  message: string;
}

export type Tone = 'good' | 'info' | 'warn' | 'neutral';

export interface LocalAIView {
  tone: Tone;
  headline: string;
  detail: string;
  canPrepare: boolean;
  /** 0..1 while downloading, otherwise null. */
  progress: number | null;
}
