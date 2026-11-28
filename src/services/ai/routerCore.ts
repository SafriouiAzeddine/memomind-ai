import {
  AIOutputError,
  AIUnavailableError,
  type AIInput,
  type AIResult,
  type AISettings,
  type AITaskType,
  type AIUnavailableReason,
  type HybridMode,
  type InferenceSource,
  type LocalModelState,
  type RecordedSource,
} from '../../types/ai';
import type { AIHistoryRecord } from '../../types/models';
import { LOCAL_OUTPUT_LANGUAGES, MAX_LOCAL_INPUT_CHARS, TASK_DEFS } from './aiTasks';
import type { StructuredKind } from './hybridAI';

export interface RouterDeps {
  generate: (req: { mode: HybridMode; prompt: string; structured: StructuredKind | null }) => Promise<{
    text: string;
    source: RecordedSource;
  }>;
  availability: { get(): LocalModelState; refresh(): Promise<LocalModelState> };
  /** navigator.onLine === false is reliable; true only means "probably online". */
  isOnline: () => boolean;
  getSettings: () => Promise<AISettings>;
  recordHistory: (r: AIHistoryRecord) => Promise<void>;
  now: () => number;
  newId: () => string;
}

export type ExecutionPlan =
  | {
      kind: 'run';
      mode: HybridMode;
      /** What we EXPECT. The real source comes from the SDK after the call. */
      expectedSource: InferenceSource;
      /** True if note content may leave the device. Show a notice before running. */
      mayUseCloud: boolean;
    }
  | { kind: 'blocked'; reason: AIUnavailableReason; message: string };

/** After this many consecutive local->cloud fallbacks we stop trying local until the user re-enables it. */
const MAX_CONSECUTIVE_LOCAL_FALLBACKS = 2;

export function createAIRouter(deps: RouterDeps) {
  let consecutiveFallbacks = 0;

  const blocked = (reason: AIUnavailableReason, message: string): ExecutionPlan => ({ kind: 'blocked', reason, message });

  async function plan(type: AITaskType, input: AIInput): Promise<ExecutionPlan> {
    const def = TASK_DEFS[type];
    const settings = await deps.getSettings();
    const online = deps.isOnline();

    let state = deps.availability.get();
    if (state.status === 'unknown') state = await deps.availability.refresh();

    const localUsable = state.status === 'available' && consecutiveFallbacks < MAX_CONSECUTIVE_LOCAL_FALLBACKS;
    const langOk =
      type !== 'translate' ||
      (LOCAL_OUTPUT_LANGUAGES as readonly string[]).includes((input.targetLanguage ?? 'en').toLowerCase().slice(0, 2));
    const tooLong = input.text.length > MAX_LOCAL_INPUT_CHARS;
    const localEligible = !def.cloudOnly && langOk && !tooLong;
    const cloudAllowed = settings.cloudFallback && !settings.privacyFirst;

    // 1. Cloud is not allowed (Privacy First or fallback disabled): local only, never touch the network.
    if (!cloudAllowed) {
      const why: AIUnavailableReason = settings.privacyFirst ? 'privacy-first-local-unavailable' : 'cloud-fallback-disabled';
      if (def.cloudOnly) {
        return blocked('cloud-required-blocked', 'This feature analyses several notes with the cloud model, which your privacy settings disable.');
      }
      if (tooLong) return blocked('input-too-long-for-local', 'This note is too long for on-device AI. Shorten it or allow cloud AI in Settings.');
      if (!langOk) return blocked(why, 'On-device AI cannot translate into this language. Allow cloud AI in Settings.');
      if (!localUsable) return blocked(why, 'On-device AI is not ready. Enable it in Settings, or allow cloud AI.');
      return { kind: 'run', mode: 'ONLY_ON_DEVICE', expectedSource: 'ON_DEVICE', mayUseCloud: false };
    }

    // 2. Cloud allowed. Local first when it is really available and suitable.
    if (localUsable && localEligible) {
      return online
        ? { kind: 'run', mode: 'PREFER_ON_DEVICE', expectedSource: 'ON_DEVICE', mayUseCloud: true }
        : { kind: 'run', mode: 'ONLY_ON_DEVICE', expectedSource: 'ON_DEVICE', mayUseCloud: false };
    }

    // 3. Cloud path. Skip the local model entirely (no repeated init attempts).
    if (!online) {
      return def.cloudOnly
        ? blocked('cloud-required-offline', 'This feature needs an Internet connection. Your notes are still fully available offline.')
        : blocked('offline-no-local', 'AI is temporarily unavailable: you are offline and on-device AI is not ready. Your notes are safe.');
    }
    return { kind: 'run', mode: 'ONLY_IN_CLOUD', expectedSource: 'IN_CLOUD', mayUseCloud: true };
  }

  async function run<T = string>(type: AITaskType, input: AIInput): Promise<AIResult<T>> {
    const p = await plan(type, input);
    if (p.kind === 'blocked') throw new AIUnavailableError(p.reason, p.message);

    const def = TASK_DEFS[type];
    const started = deps.now();
    let out: { text: string; source: RecordedSource };
    try {
      out = await deps.generate({ mode: p.mode, prompt: def.build(input), structured: def.structured });
    } catch (e) {
      throw new AIUnavailableError('sdk-error', 'The AI request failed. Your notes are unaffected.', e);
    }
    const durationMs = deps.now() - started;

    // Track repeated local->cloud fallbacks so we stop retrying a broken local model.
    if (p.expectedSource === 'ON_DEVICE') {
      consecutiveFallbacks = out.source === 'IN_CLOUD' ? consecutiveFallbacks + 1 : 0;
    }

    // Record what actually ran. Content is never stored here, only its length.
    await deps.recordHistory({
      id: deps.newId(),
      taskType: type,
      source: out.source,
      createdAt: deps.now(),
      durationMs,
      inputChars: input.text.length,
      noteId: input.noteId ?? null,
    });

    let data: unknown;
    try {
      data = def.parse(out.text);
    } catch (e) {
      throw new AIOutputError('The model returned an unexpected format. Try again.', out.text);
    }
    return { data: data as T, text: out.text, source: out.source, taskType: type, durationMs };
  }

  return {
    plan,
    run,
    /** Call after the user re-enables local AI / refreshes status. */
    resetLocalSuspension: () => {
      consecutiveFallbacks = 0;
    },
  };
}
