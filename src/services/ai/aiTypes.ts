/** Types used by UI code. Re-exports the shared AI types so components import from one place. */
import type { AISettings, LocalModelStatus, RecordedSource } from '../../types/ai';
import type { Note } from '../../types/Note';
import type { ContradictionsResult, ExtractedTasks } from './aiTasks';

export * from '../../types/ai';
export type { ContradictionsResult, ExtractedTasks, IntelligentSearchAIResult, KeyPoints } from './aiTasks';

export interface SummaryResult {
  summary: string;
  /** What Firebase AI Logic reported for THIS request (result.response.inferenceSource). */
  source: RecordedSource;
  durationMs: number;
}

export interface TextAIResult {
  text: string;
  source: RecordedSource;
  durationMs: number;
}

export interface KeyPointsResult {
  points: string[];
  source: RecordedSource;
  durationMs: number;
}

export interface TasksExtractionResult {
  tasks: ExtractedTasks['tasks'];
  source: RecordedSource;
  durationMs: number;
}

export interface ContradictionsAnalysisResult {
  summary: string;
  contradictions: ContradictionsResult['contradictions'];
  source: RecordedSource;
  durationMs: number;
}

export interface IntelligentSearchMatch {
  note: Note;
  relevance: string;
}

export interface IntelligentSearchOutcome {
  answer: string;
  matches: IntelligentSearchMatch[];
  mode: 'ai' | 'offline-local';
  source: RecordedSource | 'LOCAL_INDEX';
  durationMs: number;
  noteMessage?: string;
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

export type ExecutionScenarioId = 'A' | 'B' | 'C' | 'BLOCKED';

export interface ExecutionScenarioView {
  id: ExecutionScenarioId;
  badge: string;
  title: string;
  description: string;
  tone: Tone;
  settings: AISettings;
}
