/**
 * The ONLY AI entry point for React code.
 * Covers:
 *  - Module 2 (On-device eligible): summarizeNote, extractTasksFromNote, rewriteNote, translateNote, extractKeyPoints, correctNoteGrammar
 *  - Module 3 (Cloud AI Intelligence): analyzeLongDocument, compareNotes, detectContradictions, generateStructuredReport, askNotesQuestion
 *  - Module 4 (Multi-note task automation): generateTasksFromNotes
 *  - Module 5 (Hybrid Intelligent Search): intelligentSearchNotes (AI + deterministic offline fallback)
 *  - Scenario A/B/C status helpers: describeLocalAI, describeExecutionScenario
 * Components never import firebase/ai or hybridAI.
 */
import type { Note } from '../../types/Note';
import { aiRouter, enableLocalAI, modelAvailability } from './aiRouter';
import type { ContradictionsResult, ExtractedTasks, IntelligentSearchAIResult, KeyPoints } from './aiTasks';
import type {
  AISettings,
  ContradictionsAnalysisResult,
  ExecutionScenarioView,
  InitializeLocalAIResult,
  IntelligentSearchOutcome,
  KeyPointsResult,
  LocalAIView,
  LocalModelState,
  SummaryResult,
  TasksExtractionResult,
  TextAIResult,
} from './aiTypes';
import { searchNotesLocally } from './localSearch';

function requireContent(text: string, emptyMsg = 'Write some content first.'): string {
  const trimmed = text.trim();
  if (!trimmed) throw new Error(emptyMsg);
  return trimmed;
}

export function formatNotesBundle(notes: Note[]): string {
  return notes
    .map(
      (n, idx) =>
        `=== Note ${idx + 1} ===\n` +
        `noteId: ${n.id}\n` +
        `Title: ${n.title || 'Untitled'}\n` +
        `Folder: ${n.folder || 'General'} | Category: ${n.category || 'Uncategorized'} | Tags: ${n.tags.join(', ') || 'none'}\n` +
        `Content:\n${n.content}\n`,
    )
    .join('\n');
}

/* ------------------------------------------------------------------ Module 2: On-Device AI Assistant */

export async function summarizeNote(input: { text: string; noteId?: string | null }): Promise<SummaryResult> {
  const text = requireContent(input.text, 'Write some content first, then summarize.');
  const result = await aiRouter.run<string>('summary', { text, noteId: input.noteId ?? null });
  return { summary: result.data, source: result.source, durationMs: result.durationMs };
}

export async function extractTasksFromNote(input: { text: string; noteId?: string | null }): Promise<TasksExtractionResult> {
  const text = requireContent(input.text, 'Write some content first, then extract tasks.');
  const result = await aiRouter.run<ExtractedTasks>('tasks', { text, noteId: input.noteId ?? null });
  return { tasks: result.data.tasks, source: result.source, durationMs: result.durationMs };
}

export async function extractKeyPoints(input: { text: string; noteId?: string | null }): Promise<KeyPointsResult> {
  const text = requireContent(input.text, 'Write some content first, then extract key points.');
  const result = await aiRouter.run<KeyPoints>('keyPoints', { text, noteId: input.noteId ?? null });
  return { points: result.data.points, source: result.source, durationMs: result.durationMs };
}

export async function rewriteNote(input: { text: string; style?: string; noteId?: string | null }): Promise<TextAIResult> {
  const text = requireContent(input.text, 'Write some content first, then rewrite.');
  const result = await aiRouter.run<string>('rewrite', { text, style: input.style, noteId: input.noteId ?? null });
  return { text: result.data, source: result.source, durationMs: result.durationMs };
}

export async function correctNoteGrammar(input: { text: string; noteId?: string | null }): Promise<TextAIResult> {
  const text = requireContent(input.text, 'Write some content first, then correct text.');
  const result = await aiRouter.run<string>('grammar', { text, noteId: input.noteId ?? null });
  return { text: result.data, source: result.source, durationMs: result.durationMs };
}

export async function translateNote(input: { text: string; targetLanguage: string; noteId?: string | null }): Promise<TextAIResult> {
  const text = requireContent(input.text, 'Write some content first, then translate.');
  const result = await aiRouter.run<string>('translate', {
    text,
    targetLanguage: input.targetLanguage,
    noteId: input.noteId ?? null,
  });
  return { text: result.data, source: result.source, durationMs: result.durationMs };
}

/* ------------------------------------------------------------------ Module 3: Cloud AI Intelligence */

export async function analyzeLongDocument(input: { text: string; noteId?: string | null }): Promise<TextAIResult> {
  const text = requireContent(input.text, 'Provide document text to analyze.');
  const result = await aiRouter.run<string>('analyzeDocument', { text, noteId: input.noteId ?? null });
  return { text: result.data, source: result.source, durationMs: result.durationMs };
}

export async function compareNotes(notes: Note[]): Promise<TextAIResult> {
  if (notes.length < 2) throw new Error('Select at least 2 notes to compare.');
  const result = await aiRouter.run<string>('compareNotes', { text: formatNotesBundle(notes) });
  return { text: result.data, source: result.source, durationMs: result.durationMs };
}

export async function detectContradictions(notes: Note[]): Promise<ContradictionsAnalysisResult> {
  if (notes.length < 2) throw new Error('Select at least 2 notes to check for contradictions.');
  const result = await aiRouter.run<ContradictionsResult>('contradictions', { text: formatNotesBundle(notes) });
  return {
    summary: result.data.summary,
    contradictions: result.data.contradictions,
    source: result.source,
    durationMs: result.durationMs,
  };
}

export async function generateStructuredReport(notes: Note[], focusTopic?: string): Promise<TextAIResult> {
  if (notes.length === 0) throw new Error('Select at least 1 note to generate a report.');
  const result = await aiRouter.run<string>('structuredReport', {
    text: formatNotesBundle(notes),
    question: focusTopic?.trim() || undefined,
  });
  return { text: result.data, source: result.source, durationMs: result.durationMs };
}

export async function askNotesQuestion(notes: Note[], question: string): Promise<TextAIResult> {
  if (notes.length === 0) throw new Error('Select at least 1 note to ask a question.');
  const q = requireContent(question, 'Enter a question about your notes.');
  const result = await aiRouter.run<string>('search', { text: formatNotesBundle(notes), question: q });
  return { text: result.data, source: result.source, durationMs: result.durationMs };
}

/* ------------------------------------------------------------------ Module 4: Multi-note Task Generation */

export async function generateTasksFromNotes(notes: Note[]): Promise<TasksExtractionResult> {
  if (notes.length === 0) throw new Error('Select at least 1 note to generate tasks.');
  const result = await aiRouter.run<ExtractedTasks>('multiTasks', { text: formatNotesBundle(notes) });
  return { tasks: result.data.tasks, source: result.source, durationMs: result.durationMs };
}

/* ------------------------------------------------------------------ Module 5: Intelligent Natural-Language Search */

export async function intelligentSearchNotes(notes: Note[], rawQuery: string): Promise<IntelligentSearchOutcome> {
  const query = requireContent(rawQuery, 'Enter a search phrase or question.');
  const started = Date.now();
  const noteMap = new Map(notes.map((n) => [n.id, n]));

  // Pre-filter with local semantic/BM25 scoring when there are many notes so prompt stays focused
  const localHits = searchNotesLocally(notes, query);
  const candidates = (localHits.length > 0 ? localHits.slice(0, 15).map((h) => h.note) : notes.slice(0, 12));
  const compactBundle = candidates
    .map(
      (n) =>
        `[noteId: ${n.id}] Title: ${n.title || 'Untitled'} | Folder: ${n.folder || 'General'} | Category: ${n.category || 'Uncategorized'} | Tags: ${n.tags.join(', ')}\n` +
        `${n.content.slice(0, 800)}`,
    )
    .join('\n---\n');

  try {
    const res = await aiRouter.run<IntelligentSearchAIResult>('intelligentSearch', {
      text: compactBundle || 'No notes available.',
      question: query,
    });
    const matches = res.data.matches
      .map((m) => {
        const note = noteMap.get(m.noteId);
        return note ? { note, relevance: m.relevance } : null;
      })
      .filter((m): m is { note: Note; relevance: string } => m !== null);

    return {
      answer: res.data.answer,
      matches,
      mode: 'ai',
      source: res.source,
      durationMs: res.durationMs,
    };
  } catch (e) {
    // Graceful offline / blocked fallback: return local intelligent token ranking so search NEVER breaks!
    const fallbackMatches = localHits.slice(0, 12).map((h) => ({
      note: h.note,
      relevance:
        h.matchedTerms.length > 0
          ? `Matched terms: ${h.matchedTerms.join(', ')} — ${h.snippet}`
          : h.snippet || 'Relevant note',
    }));
    const noteMessage = e instanceof Error ? e.message : 'AI unavailable; showing smart offline index results.';
    return {
      answer:
        fallbackMatches.length > 0
          ? `Found ${fallbackMatches.length} relevant ${fallbackMatches.length === 1 ? 'note' : 'notes'} using offline smart indexing.`
          : 'No matching notes found in your local library.',
      matches: fallbackMatches,
      mode: 'offline-local',
      source: 'LOCAL_INDEX',
      durationMs: Date.now() - started,
      noteMessage,
    };
  }
}

/* ------------------------------------------------------------------ Local AI Lifecycle & Scenario Views */

export function refreshLocalAI(): Promise<LocalModelState> {
  return modelAvailability.refresh();
}

export function resetLocalSuspension(): void {
  aiRouter.resetLocalSuspension();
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
      return { ok: true, status: next.status, message: 'Local AI is ready. Tasks now run on your device when possible.' };
    }
    const why = next.lastError ? `: ${next.lastError}` : '';
    return { ok: false, status: next.status, message: `Local AI could not be prepared${why}. The app still works with cloud AI.` };
  } catch (e) {
    return {
      ok: false,
      status: modelAvailability.get().status,
      message: `Local AI could not be prepared: ${e instanceof Error ? e.message : String(e)}. The app still works with cloud AI.`,
    };
  } finally {
    unsubscribe();
  }
}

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
        detail: "Tasks run on your device when possible. If a request needs cloud intelligence, the app switches to Firebase AI Logic and tells you.",
        canPrepare: false,
        progress: null,
      };
  }
}

/**
 * Maps current device capability, network state, and AI preferences to the 3 hackathon execution scenarios.
 */
export function describeExecutionScenario(
  state: LocalModelState,
  online: boolean,
  settings: AISettings,
): ExecutionScenarioView {
  const localReady = state.status === 'available';
  const cloudAllowed = settings.cloudFallback && !settings.privacyFirst;

  if (localReady && !online) {
    return {
      id: 'A',
      badge: 'Scenario A · Offline Local',
      title: 'Local Mode (Offline)',
      description: 'Compatible device without Internet. On-device Gemini Nano handles note AI and saves everything locally in IndexedDB.',
      tone: 'good',
      settings,
    };
  }

  if (localReady && online) {
    if (!cloudAllowed) {
      return {
        id: 'A',
        badge: 'Scenario A · Privacy Local',
        title: 'Local Only (Privacy First)',
        description: 'Compatible device with cloud disabled. All eligible note AI stays 100% on your device.',
        tone: 'good',
        settings,
      };
    }
    return {
      id: 'B',
      badge: 'Scenario B · Hybrid Mode',
      title: 'Local-First Hybrid Mode',
      description: 'Simple note tasks run locally via Gemini Nano; multi-note intelligence and long documents route to Firebase AI Logic in the cloud.',
      tone: 'good',
      settings,
    };
  }

  if (!localReady && online && cloudAllowed) {
    return {
      id: 'C',
      badge: 'Scenario C · Cloud Fallback',
      title: 'Cloud Mode (Firebase AI Logic)',
      description: 'On-device model unavailable on this browser/device. Requests seamlessly fall back to Gemini in the cloud via Firebase AI Logic.',
      tone: 'info',
      settings,
    };
  }

  return {
    id: 'BLOCKED',
    badge: 'Offline · Notes Ready',
    title: 'AI Paused (Notes Fully Available)',
    description: !online
      ? 'You are offline and local AI is not ready. Create, edit, organize, and search notes offline — changes sync automatically later.'
      : 'Local AI is not ready and cloud fallback is disabled in Settings.',
    tone: 'warn',
    settings,
  };
}
