export type InferenceSource = 'ON_DEVICE' | 'IN_CLOUD';
/** UNKNOWN is stored when the SDK returns a value we do not recognise. It is never counted as local or cloud. */
export type RecordedSource = InferenceSource | 'UNKNOWN';

export type AITaskType =
  | 'summary'
  | 'tasks'
  | 'keyPoints'
  | 'rewrite'
  | 'grammar'
  | 'translate'
  | 'search'
  | 'analyzeDocument'
  | 'compareNotes'
  | 'contradictions'
  | 'structuredReport'
  | 'multiTasks'
  | 'intelligentSearch';

/** Mirrors the values returned by Chrome's LanguageModel.availability(), plus two of our own. */
export type LocalModelStatus =
  | 'unknown' // not probed yet
  | 'unsupported-browser' // not Chrome Desktop >= 139, or no LanguageModel global
  | 'unavailable' // Chrome says this device/options are not supported
  | 'downloadable'
  | 'downloading'
  | 'available';

export type HybridMode =
  | 'PREFER_ON_DEVICE'
  | 'ONLY_ON_DEVICE'
  | 'ONLY_IN_CLOUD';

export interface AISettings {
  /** Privacy First: never send note content to the cloud. Local inference only. */
  privacyFirst: boolean;
  /** Default true. When false, behaves like privacyFirst for routing purposes. */
  cloudFallback: boolean;
}

export const DEFAULT_AI_SETTINGS: AISettings = {
  privacyFirst: false,
  cloudFallback: true,
};

export interface AIInput {
  text: string;
  /** For 'translate'. BCP-47 language code or name, e.g. "en", "fr". */
  targetLanguage?: string;
  /** For 'search' / 'intelligentSearch'. */
  question?: string;
  /** Optional tone/instructions for 'rewrite'. */
  style?: string;
  noteId?: string | null;
}

export interface AIResult<T = string> {
  data: T;
  /** Raw model text (before JSON parsing). */
  text: string;
  /** The source the SDK reported for THIS request. Never the "preferred" mode. */
  source: RecordedSource;
  taskType: AITaskType;
  durationMs: number;
}

export type AIUnavailableReason =
  | 'offline-no-local' // offline and local model not usable
  | 'cloud-required-offline' // task needs the cloud model and we are offline
  | 'privacy-first-local-unavailable' // privacy first, local model not usable
  | 'cloud-fallback-disabled' // fallback off, local model not usable
  | 'cloud-required-blocked' // task needs the cloud but privacy settings forbid it
  | 'input-too-long-for-local'
  | 'sdk-error';

export class AIUnavailableError extends Error {
  readonly reason: AIUnavailableReason;

  constructor(reason: AIUnavailableReason, message: string, cause?: unknown) {
    super(message, { cause });
    this.name = 'AIUnavailableError';
    this.reason = reason;
  }
}

/** The model answered, but the output did not match the expected structure. */
export class AIOutputError extends Error {
  readonly raw: string;

  constructor(message: string, raw: string) {
    super(message);
    this.name = 'AIOutputError';
    this.raw = raw;
  }
}

export interface LocalModelState {
  status: LocalModelStatus;
  /** 0..1 while downloading via initializeDeviceModel(), else null. */
  downloadProgress: number | null;
  lastError: string | null;
  checkedAt: number | null;
}
