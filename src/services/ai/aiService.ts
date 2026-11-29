/**
 * The ONLY AI entry point for React code.
 *   summarizeNote()      -> summary + the source the SDK actually used
 *   initializeLocalAI()  -> "Prepare Local AI" (must be called from a click)
 *   describeLocalAI()    -> plain-language status for the UI
 * Components never import firebase/ai or hybridAI.
 */
import { aiRouter, enableLocalAI, modelAvailability } from './aiRouter';
import type { InitializeLocalAIResult, LocalAIView, LocalModelState, SummaryResult } from './aiTypes';

export async function summarizeNote(input: { text: string; noteId?: string | null }): Promise<SummaryResult> {
  const text = input.text.trim();
  if (!text) throw new Error('Write some content first, then summarize.');
  const result = await aiRouter.run<string>('summary', { text, noteId: input.noteId ?? null });
  return { summary: result.data, source: result.source, durationMs: result.durationMs };
}

export function refreshLocalAI(): Promise<LocalModelState> {
  return modelAvailability.refresh();
}

/**
 * Downloads/initializes Gemini Nano through the SDK. Never throws: the app keeps working
 * (with cloud AI) when this fails.
 */
export async function initializeLocalAI(onProgress?: (fraction: number) => void): Promise<InitializeLocalAIResult> {
  let state = modelAvailability.get();
  if (state.status === 'unknown') state = await modelAvailability.refresh();

  if (state.status === 'available') {
    return { ok: true, status: state.status, message: 'Local AI is already ready.' };
  }
  if (state.status === 'unsupported-browser') {
    return { ok: false, status: state.status, message: "Local AI isn't supported in this browser. Cloud AI will be used when you're online." };
  }
  if (state.status === 'unavailable') {
    return { ok: false, status: state.status, message: "Chrome reports that this device can't run the local model. Cloud AI will be used when you're online." };
  }

  const unsubscribe = onProgress
    ? modelAvailability.subscribe((s) => {
        if (s.downloadProgress !== null) onProgress(s.downloadProgress);
      })
    : () => {};
  try {
    const next = await enableLocalAI();
    if (next.status === 'available') {
      return { ok: true, status: next.status, message: 'Local AI is ready. Summaries now run on your device when possible.' };
    }
    const why = next.lastError ? `: ${next.lastError}` : '';
    return { ok: false, status: next.status, message: `Local AI could not be prepared${why}. The app still works with cloud AI.` };
  } catch (e) {
    return { ok: false, status: modelAvailability.get().status, message: `Local AI could not be prepared: ${e instanceof Error ? e.message : String(e)}. The app still works with cloud AI.` };
  } finally {
    unsubscribe();
  }
}

/**
 * Plain-language view of the local model. The hardware numbers are reference conditions from Chrome's docs;
 * the status itself comes from Chrome (LanguageModel.availability()), which is what actually decides.
 */
export function describeLocalAI(state: LocalModelState): LocalAIView {
  switch (state.status) {
    case 'unknown':
      return { tone: 'neutral', headline: 'Checking this device…', detail: '', canPrepare: false, progress: null };
    case 'unsupported-browser':
      return {
        tone: 'info',
        headline: 'Cloud AI will be used',
        detail: 'Local AI needs Chrome on a desktop computer (version 139 or later). In this browser, AI runs in the cloud when you are online.',
        canPrepare: false,
        progress: null,
      };
    case 'unavailable':
      return {
        tone: 'info',
        headline: 'Cloud AI will be used',
        detail:
          "Chrome reports that this device can't run the local model. Chrome asks for a GPU with more than 4 GB of video memory, or a CPU with 16 GB of RAM and at least 4 cores, plus 22 GB of free disk space. AI runs in the cloud when you are online.",
        canPrepare: false,
        progress: null,
      };
    case 'downloadable':
      return {
        tone: 'neutral',
        headline: 'Local AI is not prepared yet',
        detail: 'Prepare it once to download Gemini Nano. Chrome needs 22 GB of free disk space. Until then, AI runs in the cloud when you are online.',
        canPrepare: true,
        progress: null,
      };
    case 'downloading':
      return { tone: 'warn', headline: 'Preparing local AI…', detail: 'Keep this tab open while the model downloads.', canPrepare: false, progress: state.downloadProgress };
    case 'available':
      return {
        tone: 'good',
        headline: 'Local AI is ready',
        detail: "Summaries run on your device when possible. If the device can't run a request, the app switches to the cloud and tells you.",
        canPrepare: false,
        progress: null,
      };
  }
}
